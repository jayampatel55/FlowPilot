import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  SendHorizontal,
  Search,
  ChevronDown,
  Clock3,
  Reply,
  Undo2,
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
  request: string;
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
function draftKey(ticket: Ticket) {
  return "flowpilot:reply:" + ticket.request + ":" + ticket.version;
}

function App() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [page, setPage] = useState("Queue");
  const [selected, select] = useState(() =>
    Number(sessionStorage.getItem("flowpilot:selected")),
  );
  useEffect(() => {
    sessionStorage.setItem("flowpilot:selected", String(selected));
  }, [selected]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [message, setMessage] = useState(examples[0]);
  const [simulate, setSimulate] = useState(true);
  const [key, setKey] = useState(crypto.randomUUID());
  const [edits, setEdits] = useState<Record<string, string>>({});
  function changeReply(ticket: Ticket, value: string) {
    const key = draftKey(ticket);
    if (value === ticket.draft) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
    setEdits({ ...edits, [key]: value });
  }
  const queue = tickets.filter((t) => t.state !== "Sent");
  const sent = tickets.filter((t) => t.state === "Sent");
  const [search, setSearch] = useState("");
  const visible = (page === "Queue" ? queue : sent).filter((t) =>
    [t.message, t.source?.topic, t.body, "#" + String(t.id).padStart(3, "0")]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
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
    setSearch("");
    select(id);
    setPage("Queue");
  }
  const reply =
    current &&
    (edits[draftKey(current)] ??
      sessionStorage.getItem(draftKey(current)) ??
      current.draft);
  return (
    <>
      <header>
        <strong>
          <SendHorizontal /> FlowPilot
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
                setSearch("");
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
          <section className="solo form">
            <h1>New ticket</h1>
            <p>Choose an example or enter a fictional request.</p>
            <div className="flex flex-wrap gap-2">
              {examples.map((sample, i) => (
                <button
                  aria-pressed={message === sample}
                  key={i}
                  onClick={() => setMessage(sample)}
                >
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
          <section className="results">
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
            <div className="desk">
              <aside>
                <div className="listhead">
                  <h1>{page === "Queue" ? "Review queue" : "Mock outbox"}</h1>
                  <button
                    title="Refresh"
                    aria-label="Refresh"
                    disabled={busy}
                    onClick={() => perform(refresh)}
                  >
                    <RotateCcw />
                  </button>
                </div>
                <label className="search">
                  <Search />
                  <input
                    type="search"
                    placeholder="Search tickets"
                    aria-label="Search tickets"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <div className="tickets">
                  {visible.map((t) => (
                    <button
                      key={t.id}
                      className="ticket"
                      aria-current={t.id === current?.id}
                      onClick={() => select(t.id)}
                    >
                      <div className="meta">
                        <b data-topic={t.source?.topic}>
                          {t.source?.topic ?? "Pending"}
                        </b>
                        <code>#{String(t.id).padStart(3, "0")}</code>
                      </div>
                      <span className="line-clamp-2">{t.message}</span>
                      {t.state === "Failed" && <small>Run failed</small>}
                    </button>
                  ))}
                </div>
              </aside>
              {!current ? (
                <section className="empty">
                  <Inbox />
                  <h2>
                    {search
                      ? "No matching tickets"
                      : page === "Queue"
                        ? "Your queue is clear"
                        : "No approved replies yet"}
                  </h2>
                  {search ? (
                    <button onClick={() => setSearch("")}>Clear search</button>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={openTicket}
                    >
                      Try a sample ticket
                    </button>
                  )}
                </section>
              ) : (
                <>
                  <section className="reading">
                    <div className="meta">
                      <span>Customer request</span>
                      <code>#{String(current.id).padStart(3, "0")}</code>
                    </div>
                    <h2>{current.message}</h2>
                    {current.source ? (
                      <>
                        <article>
                          <b>
                            <BookOpen />
                            {current.source.title}
                          </b>
                          <p>{current.source.text}</p>
                        </article>
                        {page === "Queue" ? (
                          <div className="editor">
                            <h3>
                              <Reply />
                              Suggested reply
                            </h3>
                            <textarea
                              aria-label="Suggested reply"
                              value={reply}
                              disabled={busy}
                              maxLength={2500}
                              onChange={(e) =>
                                changeReply(current, e.target.value)
                              }
                            />
                            <footer>
                              {reply !== current.draft && (
                                <button
                                  disabled={busy}
                                  title="Restore original draft"
                                  onClick={() =>
                                    changeReply(current, current.draft)
                                  }
                                >
                                  <Undo2 /> Reset
                                </button>
                              )}
                              <button
                                className="primary ml-auto"
                                disabled={busy || !reply.trim()}
                                onClick={() =>
                                  perform(async () => {
                                    await api("approve/" + current.id, "POST", {
                                      body: reply,
                                      version: current.version,
                                    });
                                    sessionStorage.removeItem(
                                      draftKey(current),
                                    );
                                    await refresh();
                                  })
                                }
                              >
                                <Check /> Approve to outbox
                              </button>
                            </footer>
                          </div>
                        ) : (
                          <>
                            <h3>
                              <Check />
                              Approved reply
                            </h3>
                            <p className="whitespace-pre-wrap">
                              {current.body}
                            </p>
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
                  <section className="timeline" key={current.id}>
                    <h3>
                      <Activity />
                      Run timeline
                    </h3>
                    {current.events.map(([label, data], i) => {
                      const failed =
                        label === "Run failed" || label === "Lookup timed out";
                      return (
                        <details
                          key={i}
                          className={failed ? "warning" : ""}
                          open={label === "Run failed"}
                        >
                          <summary>
                            {failed ? <RotateCcw /> : <Check />}
                            {label}
                            <ChevronDown />
                          </summary>
                          <dl>
                            {Object.entries(data).map(([key, value]) => (
                              <div key={key}>
                                <dt>{key}</dt>
                                <dd>{String(value)}</dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      );
                    })}
                    {current.state === "Review" && (
                      <div className="waiting">
                        <Clock3 />
                        Awaiting approval
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
