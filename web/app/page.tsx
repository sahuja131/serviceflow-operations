"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  Inbox,
  ListChecks,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import {
  api,
  code,
  labels,
  type Board,
  type Demo,
  type Job,
  type Member,
  type Stage,
} from "./client";
import RequestDialog, { Status } from "./dialog";

const stageIcons = {
  new: Inbox,
  assigned: UserCheck,
  in_progress: CircleDashed,
  completed: CircleCheck,
};

function Avatar({ person }: { person: Member }) {
  return (
    <span aria-hidden="true" className={"avatar " + person.id}>
      {person.name
        .split(" ")
        .map((word) => word[0])
        .join("")}
    </span>
  );
}

function Team({
  team,
  jobs,
  selected,
  select,
}: {
  team: Member[];
  jobs: Job[];
  selected: string;
  select: (id: string) => void;
}) {
  const active = jobs.filter(
    (r) => r.status === "assigned" || r.status === "in_progress",
  );
  return (
    <aside className="panel team">
      <h2>
        <UsersRound size={19} />
        Team workload
      </h2>
      <p>Active requests per employee</p>
      {team.map((person) => {
        const tasks = active.filter((job) => job.assignee_id === person.id);
        const assigned = tasks.filter(
          (job) => job.status === "assigned",
        ).length;
        const width = (n: number) =>
          (active.length ? (100 * n) / active.length : 0) + "%";
        return (
          <button
            className="teammate"
            key={person.id}
            aria-pressed={selected === person.id}
            onClick={() => select(selected === person.id ? "" : person.id)}
          >
            <span className="row">
              <Avatar person={person} />
              {person.name}
              <b>{tasks.length}</b>
            </span>
            <span className="track" aria-hidden="true">
              <i className="assigned" style={{ width: width(assigned) }} />
              <i
                className="in_progress"
                style={{ width: width(tasks.length - assigned) }}
              />
            </span>
            <span className="sr">
              {assigned} assigned, {tasks.length - assigned} in progress. Filter
              queue by employee.
            </span>
          </button>
        );
      })}
      <div className="legend">
        <span className="assigned">
          <i />
          Assigned
        </span>
        <span className="in_progress">
          <i />
          In progress
        </span>
      </div>
    </aside>
  );
}

export default function Dashboard() {
  const [demo, setDemo] = useState<Demo>();
  const [board, setBoard] = useState<Board>();
  const [actorID, setActorID] = useState("");
  const [dialog, setDialog] = useState<Job | "create" | null>(null);
  const [filter, setFilter] = useState<Stage | null>(null);
  const [staff, setStaff] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function reset() {
    setFilter(null);
    setStaff("");
    setQuery("");
  }
  async function load(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const info = demo ?? (await api<Demo>("demo"));
      const person = id || info.actors[0].id;
      setDemo(info);
      setActorID(person);
      setBoard(await api<Board>("board", person));
    } catch {
      setError(
        "Could not load requests. Check the local server and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load("");
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function save(path: string, method: string, body: object) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await api<Job>(path, actorID, method, body);
      setDialog(null);
      reset();
      // Never leave the form open after a successful write if the next read fails.
      setBoard(undefined);
      try {
        setBoard(await api<Board>("board", actorID));
        setNotice(
          code(saved.id) +
            (method === "POST" ? " created" : " updated") +
            " · " +
            labels[saved.status],
        );
      } catch {
        setError("Saved. Refresh to load the updated queue.");
      }
    } catch (cause) {
      setError(
        cause instanceof TypeError
          ? "Connection lost. Refresh the queue before retrying."
          : cause instanceof Error
            ? cause.message
            : "Unable to save. Refresh and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const owner = board?.actor.role === "owner";
  const team = demo?.actors.filter((a) => a.role === "employee") ?? [];
  const stages = (Object.keys(labels) as Stage[]).filter(
    (k) => owner || k !== "new",
  );
  const results = (board?.requests ?? []).filter((job) => {
    const text = [job.service, job.customer, code(job.id)]
      .join(" ")
      .toLowerCase();
    return (
      (!filter || filter === job.status) &&
      (!staff || staff === job.assignee_id) &&
      text.includes(query.trim().toLowerCase())
    );
  });

  return (
    <>
      <header>
        <div className="wrap top">
          <div className="brand">
            <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
              <rect width="40" height="40" fill="#103f36" rx="11" />
              <path fill="#aaf78f" d="M16 9h17l-5 7H11zm-5 15h18l-5 7H6z" />
              <path fill="#fff" d="M11 16h8l10 8h-9z" />
            </svg>
            ServiceFlow
          </div>
          <span className="business">
            <Building2 size={16} />
            {demo?.business}
          </span>
          {demo && (
            <div className="switch">
              <span>Demo view</span>
              <label className="role">
                <UserRound size={16} />
                <select
                  aria-label="Demo view"
                  value={actorID}
                  disabled={busy}
                  onChange={(e) => {
                    reset();
                    setBoard(undefined);
                    void load(e.target.value);
                  }}
                >
                  {demo.actors.map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.role === "owner" ? "Owner" : "Employee"} · {a.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </label>
            </div>
          )}
        </div>
      </header>
      <main className="wrap">
        {!dialog && error && (
          <div className="error" role="alert">
            {error}
            <button
              className="secondary"
              onClick={() => load(actorID)}
              disabled={busy}
            >
              Retry
            </button>
          </div>
        )}
        {!board && !error && <p role="status">Loading workspace…</p>}
        {board && (
          <>
            <div className="heading">
              <div>
                <h1>{owner ? "Service requests" : "My tasks"}</h1>
                <p>
                  {owner
                    ? "Manage incoming work and assignments."
                    : "Work assigned to " + board.actor.name + "."}
                </p>
              </div>
              <div className="row">
                <button
                  className="icon secondary"
                  aria-label="Refresh queue"
                  title="Refresh queue"
                  disabled={busy}
                  onClick={() => load(actorID)}
                >
                  <RefreshCw size={17} />
                </button>
                {owner && (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => {
                      setDialog("create");
                      setError("");
                    }}
                  >
                    <Plus size={18} />
                    New request
                  </button>
                )}
              </div>
            </div>

            <div className="stats" aria-label="Filter by status">
              {stages.map((stage) => {
                const Icon = stageIcons[stage];
                return (
                  <button
                    key={stage}
                    aria-pressed={filter === stage}
                    className={"stat panel " + stage}
                    onClick={() => setFilter(stage === filter ? null : stage)}
                  >
                    <div className="tile">
                      <Icon size={22} />
                    </div>
                    <span>
                      {labels[stage]}
                      <strong>{board.counts[stage]}</strong>
                    </span>
                    <ArrowUpRight className="up" size={16} />
                  </button>
                );
              })}
            </div>

            <div className={owner ? "columns" : ""}>
              <section className="queue panel">
                <div className="bar">
                  <h2>
                    {owner ? "Request queue" : "Task queue"}
                    <span className="count">{results.length}</span>
                  </h2>
                  <label className="search">
                    <Search size={17} />
                    <input
                      type="search"
                      placeholder="Search requests"
                      aria-label="Search requests"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                </div>
                {(filter || staff || query) && (
                  <div className="filters">
                    {filter && (
                      <button onClick={() => setFilter(null)}>
                        {labels[filter]}
                        <X size={14} />
                      </button>
                    )}
                    {staff && (
                      <button onClick={() => setStaff("")}>
                        {team.find((t) => t.id === staff)?.name}
                        <X size={14} />
                      </button>
                    )}
                    <button className="clear" onClick={reset}>
                      Clear filters
                    </button>
                  </div>
                )}
                <div className={"list " + (owner ? "owner" : "employee")}>
                  <div className="job table-head" aria-hidden="true">
                    <span>Service</span>
                    <span>Customer</span>
                    {owner && <span>Assigned to</span>}
                    <span>Status</span>
                  </div>
                  {results.map((job) => {
                    const person = team.find((p) => p.id === job.assignee_id);
                    return (
                      <button
                        key={job.id}
                        className="job"
                        disabled={busy}
                        onClick={() => {
                          setDialog(job);
                          setError("");
                        }}
                      >
                        <span className="name">
                          {job.service}
                          <span className="ref">{code(job.id)}</span>
                        </span>
                        <span className="customer">{job.customer}</span>
                        {owner && (
                          <span className="who">
                            {person ? (
                              <>
                                <Avatar person={person} />
                                {person.name}
                              </>
                            ) : (
                              <span className="missing">
                                <UserRound size={15} />
                                Unassigned
                              </span>
                            )}
                          </span>
                        )}
                        <Status value={job.status} />
                        <ChevronRight size={16} className="arrow" />
                      </button>
                    );
                  })}
                  {!results.length && (
                    <div className="empty">
                      <ListChecks size={26} />
                      <p>
                        {query || filter || staff
                          ? "No requests match your filters."
                          : "No tasks assigned yet."}
                      </p>
                    </div>
                  )}
                </div>
              </section>
              {owner && (
                <Team
                  team={team}
                  jobs={board.requests}
                  selected={staff}
                  select={setStaff}
                />
              )}
            </div>
            <footer>
              Local demo · Fictional data · Anyone can switch views without
              signing in.
            </footer>
            {dialog && (
              <RequestDialog
                item={dialog}
                owner={owner}
                team={team}
                busy={busy}
                error={error}
                close={() => {
                  setDialog(null);
                  setError("");
                }}
                save={save}
              />
            )}
          </>
        )}
        {notice && (
          <div className="toast" role="status">
            <CircleCheck size={18} />
            {notice}
          </div>
        )}
      </main>
    </>
  );
}
