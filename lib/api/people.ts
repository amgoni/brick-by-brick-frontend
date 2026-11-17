import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type { Person } from "@/lib/api/types";

/** GET /people: everyone in the company, by name. */
export function listPeople(options?: Pick<ApiRequest, "signal">) {
  return apiFetch<Person[]>("/people", options);
}
