import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Workflow,
  Inbox,
  Send,
  ChartNoAxesCombined,
  Plus,
  BookOpen,
  Check,
  Activity,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import "./style.css";

type Ticket = {
  id: number;
  message: string;
  state: string;
  version: number;
  draft: string;
  body: string;
  sent_at: string;
  source?: { title: string; text: string; topic: string };
  events: [string, Record<string, unknown>][];
};
type Result = {
  message: string;
  expected: string;
  actual: string;
  passed: boolean;
};
const examples = [
  "I was charged twice for my monthly plan. Can you refund both payments?",
  "My password reset link expired. Can you help?",
  "How do I cancel my subscription?",
  "Something looks different today.",
];
async function api(path: string, method = "GET", data?: unknown) {
  const response = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok)
    throw Error(
      "Request failed (" +
        response.status +
        "). Refresh to check the latest state.",
    );
  return response.json();
}
function App() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [page, setPage] = useState("Queue");
  const [selected, select] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [message, setMessage] = useState(examples[0]);
  const [simulate, setSimulate] = useState(true);
  const [key, setKey] = useState(crypto.randomUUID());
  const [edits, edit] = useState<Record<number, string>>({});
  const queue = tickets.filter((t) => t.state !== "Sent");
  const sent = tickets.filter((t) => t.state === "Sent");
  const visible = page === "Queue" ? queue : sent;
  const current = visible.find((t) => t.id === selected) ?? visible[0];
  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setTickets(await api("tickets"));
  }
  useEffect(() => {
    void perform(refresh);
  }, []);
  function openTicket() {
    setMessage(examples[0]);
    setKey(crypto.randomUUID());
    setPage("New ticket");
  }
  async function submit() {
    const id = await api("tickets/" + key, "PUT", { message, simulate });
    await refresh();
    select(id);
    setPage("Queue");
  }
  const reply = current && (edits[current.id] ?? current.draft);
  return (
    <>
      <header>
        <strong>
          <Workflow /> FlowPilot
        </strong>
        <nav>
          {[
            [Inbox, "Queue", queue.length],
            [Send, "Outbox", sent.length],
            [ChartNoAxesCombined, "Evaluation", null],
          ].map(([Icon, label, count]: any) => (
            <button
              disabled={busy}
              key={label}
              className={page === label ? "active" : ""}
              onClick={() => {
                setPage(label);
                if (label === "Evaluation")
                  void perform(async () => setResults(await api("evaluation")));
              }}
            >
              <Icon />
              {label} {count !== null && <small>{count}</small>}
            </button>
          ))}
        </nav>
        <button className="primary" disabled={busy} onClick={openTicket}>
          <Plus /> New ticket
        </button>
      </header>
      <main>
        {error && <p role="alert">{error}</p>}
        {busy && <progress />}
        {page === "New ticket" ? (
          <section className="solo">
            <h1>New ticket</h1>
            <p>Choose an example or enter a fictional request.</p>
            <div className="flex flex-wrap gap-2">
              {examples.map((sample, i) => (
                <button key={i} onClick={() => setMessage(sample)}>
                  {["Billing", "Access", "Plans", "Other"][i]}
                </button>
              ))}
            </div>
            <textarea
              aria-label="Request"
              maxLength={2500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <label>
              <input
                type="checkbox"
                checked={simulate}
                onChange={(e) => setSimulate(e.target.checked)}
              />{" "}
              Simulate one policy timeout
            </label>
            <button
              className="primary mt-6"
              disabled={busy || !message.trim()}
              onClick={() => perform(submit)}
            >
              Run agent <ArrowUpRight />
            </button>
          </section>
        ) : page === "Evaluation" ? (
          <section>
            <h1>Routing evaluation</h1>
            <p>
              {results.filter((r) => r.passed).length} of {results.length}{" "}
              examples matched the expected topic and policy.
            </p>
            {results.map((r) => (
              <div className="row" key={r.message}>
                <b>{r.passed ? "Pass" : "Miss"}</b> {r.message}
                <span>
                  Expected {r.expected} · Got {r.actual}
                </span>
              </div>
            ))}
          </section>
        ) : (
          <>
            <div className="title">
              <h1>{page === "Queue" ? "Review queue" : "Mock outbox"}</h1>
              <button disabled={busy} onClick={() => perform(refresh)}>
                <RotateCcw /> Refresh
              </button>
            </div>
            {!current ? (
              <section className="solo">
                <h2>
                  {page === "Queue"
                    ? "Your queue is clear"
                    : "No approved replies yet"}
                </h2>
                <p>Run a fictional ticket to see the agent in action.</p>
                <button className="primary" onClick={openTicket}>
                  Try a sample ticket
                </button>
              </section>
            ) : (
              <div className="desk">
                <aside>
                  {visible.map((t) => (
                    <button
                      key={t.id}
                      className={
                        "ticket " + (t.id === current.id ? "chosen" : "")
                      }
                      onClick={() => select(t.id)}
                    >
                      <div className="flex justify-between items-center">
                        <b>
                          #{String(t.id).padStart(3, "0")} ·{" "}
                          {t.source?.topic ?? "Pending"}
                        </b>
                        <small>{t.state}</small>
                      </div>
                      <span className="line-clamp-2">{t.message}</span>
                    </button>
                  ))}
                </aside>
                <section>
                  <div className="eyebrow">
                    Customer request · #{current.id}
                  </div>
                  <h2>{current.message}</h2>
                  {current.source ? (
                    <>
                      <article>
                        <b>
                          <BookOpen /> {current.source.title}
                        </b>
                        <p>{current.source.text}</p>
                      </article>
                      {page === "Queue" ? (
                        <>
                          <h3>Suggested reply</h3>
                          <textarea
                            aria-label="Suggested reply"
                            value={reply}
                            maxLength={2500}
                            onChange={(e) =>
                              edit({ ...edits, [current.id]: e.target.value })
                            }
                          />
                          <button
                            className="primary ml-auto"
                            disabled={busy || !reply.trim()}
                            onClick={() =>
                              perform(async () => {
                                await api("approve/" + current.id, "POST", {
                                  body: reply,
                                  version: current.version,
                                });
                                await refresh();
                              })
                            }
                          >
                            <Check /> Approve to outbox
                          </button>
                        </>
                      ) : (
                        <>
                          <h3>Approved reply</h3>
                          <p className="whitespace-pre-wrap">{current.body}</p>
                          <small>{current.sent_at} UTC</small>
                          <details>
                            <summary>Original draft</summary>
                            {current.draft}
                          </details>
                        </>
                      )}
                    </>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        perform(async () => {
                          await api("retry/" + current.id, "POST");
                          await refresh();
                        })
                      }
                    >
                      Retry run
                    </button>
                  )}
                </section>
                <section key={current.id}>
                  <h3>
                    <Activity /> Run timeline
                  </h3>
                  {current.events.map(([label, data], i) => (
                    <details key={i} open={label === "Run failed"}>
                      <summary>{label}</summary>
                      <pre>{JSON.stringify(data, null, 2)}</pre>
                    </details>
                  ))}
                  {current.state === "Review" && (
                    <div className="waiting">Awaiting approval</div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
