import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type { Development, PropertyUnit, ReserveInput, SellInput } from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

const unitPath = (id: string) => `/units/${encodeURIComponent(id)}`;

/** GET /developments: each with its unit counts and sold value. */
export function listDevelopments(options?: Options) {
  return apiFetch<Development[]>("/developments", options);
}

/** GET /developments/:id/units: in stacking-plan order, top floor first. */
export function listUnits(developmentId: string, options?: Options) {
  return apiFetch<PropertyUnit[]>(
    `/developments/${encodeURIComponent(developmentId)}/units`,
    options,
  );
}

/** POST /units/:id/reserve → the unit, held for 14 days. 409 if it isn't available. */
export function reserveUnit(id: string, input: ReserveInput) {
  return apiFetch<PropertyUnit>(`${unitPath(id)}/reserve`, { method: "POST", body: input });
}

/** POST /units/:id/release → the unit, available again. 409 if it isn't reserved. */
export function releaseUnit(id: string) {
  return apiFetch<PropertyUnit>(`${unitPath(id)}/release`, { method: "POST" });
}

/** POST /units/:id/sell → the unit, sold. 409 if it's taken, or reserved for someone else. */
export function sellUnit(id: string, input: SellInput) {
  return apiFetch<PropertyUnit>(`${unitPath(id)}/sell`, { method: "POST", body: input });
}
