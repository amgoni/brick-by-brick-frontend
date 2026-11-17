import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  ApprovalQueue,
  FieldTask,
  FieldToday,
  MaterialRequest,
  MaterialRequestInput,
} from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

/** GET /field/today?siteId= : one site's morning; the first site under way when it's left out. */
export function getFieldToday(siteId: string | null, options?: Options) {
  return apiFetch<FieldToday>("/field/today", { ...options, query: siteId ? { siteId } : {} });
}

/** POST /field/clock → your clock-in now: in at the site, or out if you're in. */
export function toggleClock(siteId: string) {
  return apiFetch<FieldToday["clock"]>("/field/clock", { method: "POST", body: { siteId } });
}

/** POST /field/plan → 201 with the task, on the site's plan for today. */
export function addTask(input: { siteId: string; label: string; when?: string }) {
  return apiFetch<FieldTask>("/field/plan", { method: "POST", body: input });
}

/** POST /field/plan/:id/toggle → the task, done or not. */
export function toggleTask(id: string) {
  return apiFetch<FieldTask>(`/field/plan/${encodeURIComponent(id)}/toggle`, { method: "POST" });
}

/** GET /approvals: everything waiting for a decision, oldest first, and your limit. */
export function getApprovalQueue(options?: Options) {
  return apiFetch<ApprovalQueue>("/approvals", options);
}

/** POST /material-requests → 201 with the request, numbered, waiting for approval. */
export function requestMaterials(input: MaterialRequestInput) {
  return apiFetch<MaterialRequest>("/material-requests", { method: "POST", body: input });
}
