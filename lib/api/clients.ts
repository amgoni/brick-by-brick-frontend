import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type { ClientDetail, ClientInput, ClientSummary, ImportResult } from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

const clientPath = (id: string) => `/clients/${encodeURIComponent(id)}`;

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
