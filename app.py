import json
import os
import sqlite3
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, StringConstraints

import agent

app = FastAPI(title="FlowPilot")
Message = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2500)
]


class Ticket(BaseModel):
    message: Message
    simulate: bool = False


class Approval(BaseModel):
    body: Message
    version: int = Field(ge=0)


@contextmanager
def database():
    db = sqlite3.connect(os.getenv("FLOWPILOT_DB", "flowpilot.db"), timeout=10)
    db.row_factory = sqlite3.Row
    try:
        with db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY, request TEXT UNIQUE, message TEXT, simulate INTEGER, state TEXT, version INTEGER DEFAULT 0, source TEXT, draft TEXT, events TEXT)"
            )
            db.execute(
                "CREATE TABLE IF NOT EXISTS outbox(ticket INTEGER PRIMARY KEY, body TEXT, sent_at TEXT DEFAULT CURRENT_TIMESTAMP)"
            )
            db.execute("BEGIN IMMEDIATE")
            yield db
    finally:
        db.close()


def get(db, ticket):
    row = db.execute("SELECT * FROM tickets WHERE id=?", (ticket,)).fetchone()
    if not row:
        raise HTTPException(404, "Ticket missing")
    return dict(row)


@app.get("/api/tickets")
def tickets():
    with database() as db:
        rows = db.execute(
            "SELECT tickets.*,body,sent_at FROM tickets LEFT JOIN outbox ON id=ticket ORDER BY id DESC"
        )
        return [
            dict(
                dict(row),
                events=json.loads(row["events"]),
                source=json.loads(row["source"] or "null"),
            )
            for row in rows
        ]


@app.put("/api/tickets/{request_id}")
def create(request_id: UUID, data: Ticket):
    with database() as db:
        db.execute(
            "INSERT OR IGNORE INTO tickets(request,message,simulate,state,events) VALUES(?,?,?,'Received','[]')",
            (str(request_id), data.message, data.simulate),
        )
        row = db.execute(
            "SELECT * FROM tickets WHERE request=?", (str(request_id),)
        ).fetchone()
        if row["message"] != data.message or row["simulate"] != data.simulate:
            raise HTTPException(409, "Request ID already used")
        ticket = row["id"]
        if row["version"] or row["state"] != "Received":
            return ticket
    return process(ticket)


@app.post("/api/retry/{ticket}")
def process(ticket: int):
    with database() as db:
        row = get(db, ticket)
        if row["state"] not in ("Received", "Failed"):
            raise HTTPException(409, "Run already completed")
    events = json.loads(row["events"])
    try:
        source, draft = agent.run(row["message"], row["simulate"], events)
        citation = source.model_dump_json(exclude={"keywords", "reply"})
        state = "Review"
    except (
        httpx.HTTPError,
        ValueError,
        KeyError,
        TypeError,
        OSError,
        StopIteration,
    ) as error:
        events.append(
            [
                "Run failed",
                {
                    "error": type(error).__name__,
                    "hint": "Check policies.json and the local model, then retry.",
                },
            ]
        )
        state, citation, draft = "Failed", None, None
    with database() as db:
        db.execute(
            "UPDATE tickets SET state=?,source=?,draft=?,events=?,version=version+1 WHERE id=? AND version=?",
            (state, citation, draft, json.dumps(events), ticket, row["version"]),
        )
    return ticket


@app.post("/api/approve/{ticket}")
def approve(ticket: int, data: Approval):
    with database() as db:
        row = get(db, ticket)
        if row["state"] == "Sent":
            if (
                db.execute(
                    "SELECT body FROM outbox WHERE ticket=?", (ticket,)
                ).fetchone()[0]
                == data.body
            ):
                return ticket
            raise HTTPException(409, "Already approved with another reply")
        if row["state"] != "Review" or data.version != row["version"]:
            raise HTTPException(409, "Refresh and review the latest draft")
        events = json.loads(row["events"]) + [
            ["Approved", {"edited": data.body != row["draft"]}],
            ["Saved to mock outbox", {"ticket": ticket}],
        ]
        db.execute("INSERT INTO outbox(ticket,body) VALUES(?,?)", (ticket, data.body))
        db.execute(
            "UPDATE tickets SET state='Sent',version=version+1,events=? WHERE id=?",
            (json.dumps(events), ticket),
        )
    return ticket


@app.get("/api/evaluation")
def evaluation():
    from evaluate import evaluate

    return evaluate()


app.mount("/", StaticFiles(directory="dist", html=True, check_dir=False))
