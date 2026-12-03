import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type { StaffInput, StaffMember, Workplace } from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

/** GET /staff: everyone, by name, with where they are today. */
export function listStaff(options?: Options) {
  return apiFetch<StaffMember[]>("/staff", options);
}

/** POST /staff → 201 with the person. */
export function addPerson(input: StaffInput) {
  return apiFetch<StaffMember>("/staff", { method: "POST", body: input });
}

/** GET /workplaces: head office, the yard, and every project that isn't finished. */
export function listWorkplaces(options?: Options) {
  return apiFetch<Workplace[]>("/workplaces", options);
}
