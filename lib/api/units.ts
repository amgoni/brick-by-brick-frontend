import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type { UnitInput, UnitOfMeasure } from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

const path = (id: string) => `/units-of-measure/${encodeURIComponent(id)}`;

/** GET /units-of-measure: by name, each with how many records use it. */
export function listUnits(options?: Options) {
  return apiFetch<UnitOfMeasure[]>("/units-of-measure", options);
}

/** POST /units-of-measure → 201 with the unit. 409 if its symbol is taken. */
export function createUnit(input: UnitInput) {
  return apiFetch<UnitOfMeasure>("/units-of-measure", { method: "POST", body: input });
}

/** PUT /units-of-measure/:id → the unit. Saved invoices keep the symbol they had. */
export function updateUnit(id: string, input: UnitInput) {
  return apiFetch<UnitOfMeasure>(path(id), { method: "PUT", body: input });
}

/** DELETE /units-of-measure/:id → 204. 409 while anything uses it. */
export function deleteUnit(id: string) {
  return apiFetch<void>(path(id), { method: "DELETE" });
}
