import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { type Job, type Member, type Stage, code, labels } from "./client";

export function Status({ value }: { value: Stage }) {
  return (
    <span className={"status " + value}>
      <i />
      {labels[value]}
    </span>
  );
}

type Props = {
  item: Job | "create";
  owner: boolean;
  team: Member[];
  busy: boolean;
  error: string;
  close: () => void;
  save: (path: string, method: string, body: object) => Promise<void>;
};

export default function RequestDialog({
  item,
  owner,
  team,
  busy,
  error,
  close,
  save,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState(
    item === "create" ? "" : (item.assignee_id ?? ""),
  );
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(
      "requests",
      "POST",
      Object.fromEntries(new FormData(event.currentTarget)),
    );
  }

  function view(job: Job) {
    const path = "requests/" + job.id;
    const changed = selection !== (job.assignee_id ?? "");
    const canAssign =
      owner && (job.status === "new" || job.status === "assigned");
    const next =
      job.status === "assigned"
        ? "in_progress"
        : job.status === "in_progress"
          ? "completed"
          : null;
    const assigned = team.find((person) => person.id === job.assignee_id);

    let action: ReactNode = null;
    if (changed && canAssign) {
      action = (
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            save(path + "/assignment", "PUT", {
              version: job.version,
              assignee_id: selection || null,
            })
          }
        >
          {selection ? "Save assignment" : "Unassign"} <Check size={17} />
        </button>
      );
    } else if (next) {
      action = (
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            save(path + "/status", "PATCH", {
              version: job.version,
              status: next,
            })
          }
        >
          {next === "completed" ? "Mark complete" : "Start work"}{" "}
          <ArrowRight size={17} />
        </button>
      );
    }
    return (
      <>
        <div className="row">
          <span className="ref">{code(job.id)}</span>
          <Status value={job.status} />
        </div>
        <h2 id="dialog-title">{job.service}</h2>
        <dl>
          <dt>Customer</dt>
          <dd>{job.customer}</dd>
          <dt>Work notes</dt>
          <dd>{job.notes || "No notes added."}</dd>
          {!canAssign && (
            <>
              <dt>Assigned to</dt>
              <dd>{assigned?.name}</dd>
            </>
          )}
        </dl>
        {canAssign && (
          <label>
            Assigned to
            <select
              disabled={busy}
              value={selection}
              onChange={(e) => setSelection(e.target.value)}
            >
              <option value="">Unassigned</option>
              {team.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="actions">
          <button className="secondary" onClick={close} disabled={busy}>
            Close
          </button>
          {action}
        </div>
      </>
    );
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <button
        className="icon close"
        onClick={close}
        aria-label="Close dialog"
        disabled={busy}
      >
        <X size={19} />
      </button>
      {item === "create" ? (
        <form onSubmit={create}>
          <h2 id="dialog-title">New request</h2>
          <p>Use fictional customer details for this demo.</p>
          <label>
            Customer
            <input
              name="customer"
              maxLength={80}
              required
              pattern=".*\S.*"
              placeholder="Customer name"
            />
          </label>
          <label>
            Service
            <input
              name="service"
              maxLength={100}
              required
              pattern=".*\S.*"
              placeholder="What needs doing?"
            />
          </label>
          <label>
            Work notes (optional)
            <textarea
              name="notes"
              rows={3}
              maxLength={500}
              placeholder="Add details for the team"
            />
          </label>
          <div className="actions">
            <button
              type="button"
              className="secondary"
              onClick={close}
              disabled={busy}
            >
              Cancel
            </button>
            <button type="submit" className="primary" disabled={busy}>
              Create request <ArrowRight size={17} />
            </button>
          </div>
        </form>
      ) : (
        view(item)
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
