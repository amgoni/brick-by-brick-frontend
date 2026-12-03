import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type { Supplier, SupplierDetail, SupplierInput } from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

/** GET /suppliers: every supplier, by name. */
export function listSuppliers(options?: Options) {
  return apiFetch<Supplier[]>("/suppliers", options);
}

/** GET /suppliers/:id */
export function getSupplier(id: string, options?: Options) {
  return apiFetch<SupplierDetail>(`/suppliers/${encodeURIComponent(id)}`, options);
}

/** POST /suppliers → 201 with the new supplier, under review. 409 if the name is taken. */
export function createSupplier(input: SupplierInput) {
  return apiFetch<SupplierDetail>("/suppliers", { method: "POST", body: input });
}

/** POST /suppliers/:id/approve, or /unblock → the supplier. 409 if it can't move that way. */
export function decideSupplier(id: string, action: "approve" | "unblock") {
  return apiFetch<SupplierDetail>(`/suppliers/${encodeURIComponent(id)}/${action}`, {
    method: "POST",
  });
}

/** POST /suppliers/:id/block → the supplier, blocked, with the reason as its note. */
export function blockSupplier(id: string, reason: string) {
  return apiFetch<SupplierDetail>(`/suppliers/${encodeURIComponent(id)}/block`, {
    method: "POST",
    body: { reason },
  });
}
