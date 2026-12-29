export type Stage = "new" | "assigned" | "in_progress" | "completed";
export type Member = { id: string; name: string; role: "owner" | "employee" };
export type Job = {
  id: number;
  customer: string;
  service: string;
  notes: string;
  assignee_id: string | null;
  status: Stage;
  version: number;
};
export type Demo = { business: string; actors: Member[] };
export type Board = {
  actor: Member;
  counts: Record<Stage, number>;
  requests: Job[];
};

export const labels = {
  new: "New",
  assigned: "Assigned",
  in_progress: "In progress",
  completed: "Completed",
};
export const code = (id: number) => "SF-" + String(id).padStart(3, "0");

export async function api<T>(
  path: string,
  actor?: string,
  method = "GET",
  body?: object,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (actor) headers["X-Demo-Actor"] = actor;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch("/api/" + path, {
    headers,
    method,
    cache: "no-store",
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))).detail;
    if (typeof detail === "string") throw new Error(detail);
    if (response.status === 422)
      throw new Error("Check the names, lengths and characters in the form.");
    throw new Error(
      "The server could not process this request. Please refresh.",
    );
  }
  return response.json();
}
