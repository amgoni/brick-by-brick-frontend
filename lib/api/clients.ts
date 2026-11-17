import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  ActivityInput,
  ClientDetail,
  ClientInput,
  ClientSummary,
  ImportResult,
  Lead,
  LeadInput,
} from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

const clientPath = (id: string) => `/clients/${encodeURIComponent(id)}`;
const leadPath = (id: string) => `/leads/${encodeURIComponent(id)}`;

/** GET /clients: by name, each with what it's linked to and what it owes. */
export function listClients(options?: Options) {
  return apiFetch<ClientSummary[]>("/clients", options);
}

/** GET /clients/:id: with its timeline. */
export function getClient(id: string, options?: Options) {
  return apiFetch<ClientDetail>(clientPath(id), options);
}

/** POST /clients → 201 with the client. 409 if the name or the email is already a client's. */
export function createClient(input: ClientInput) {
  return apiFetch<ClientDetail>("/clients", { method: "POST", body: input });
}

/** POST /clients/import → the clients added, and the rows skipped with why. */
export function importClients(clients: ClientInput[]) {
  return apiFetch<ImportResult>("/clients/import", { method: "POST", body: { clients } });
}

/** POST /clients/:id/activity → 201 with the client, the activity on its timeline. */
export function logActivity(id: string, input: ActivityInput) {
  return apiFetch<ClientDetail>(`${clientPath(id)}/activity`, { method: "POST", body: input });
}

/** GET /leads: open enquiries, most recently touched first. */
export function listLeads(options?: Options) {
  return apiFetch<Lead[]>("/leads", options);
}

/** POST /leads → 201 with the enquiry. */
export function createLead(input: LeadInput) {
  return apiFetch<Lead>("/leads", { method: "POST", body: input });
}

/** POST /leads/:id/viewing → the lead, with a viewing booked. */
export function bookViewing(id: string, at: string) {
  return apiFetch<Lead>(`${leadPath(id)}/viewing`, { method: "POST", body: { at } });
}

/** POST /leads/:id/offer → the lead, offer sent. */
export function sendOffer(id: string) {
  return apiFetch<Lead>(`${leadPath(id)}/offer`, { method: "POST" });
}

/** POST /leads/:id/reserve → the lead, now a client with a unit held. 409 if the unit's taken. */
export function reserveForLead(id: string, input: { unitId: string; fee: number }) {
  return apiFetch<Lead>(`${leadPath(id)}/reserve`, { method: "POST", body: input });
}
