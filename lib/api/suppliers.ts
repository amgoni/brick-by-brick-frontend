import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  PaymentRun,
  QuoteInput,
  QuoteRequest,
  QuoteRequestInput,
  Supplier,
  SupplierBill,
  SupplierDetail,
  SupplierInput,
} from "@/lib/api/types";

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

/** GET /quote-requests: newest first, each with its quotes scored. */
export function listQuoteRequests(options?: Options) {
  return apiFetch<QuoteRequest[]>("/quote-requests", options);
}

/**
 * POST /quote-requests/:id/award → the request, awarded, with the purchase
 * order drafted from the quote. 409 if it's already awarded or still open.
 */
export function awardQuote(requestId: string, quoteId: string) {
  return apiFetch<QuoteRequest>(`/quote-requests/${encodeURIComponent(requestId)}/award`, {
    method: "POST",
    body: { quoteId },
  });
}

/** GET /supplier-bills: soonest due first. */
export function listSupplierBills(options?: Options) {
  return apiFetch<SupplierBill[]>("/supplier-bills", options);
}

/** POST /supplier-bills/:id/approve → the bill, in the next payment run. 409 if it doesn't match. */
export function approveBill(id: string) {
  return apiFetch<SupplierBill>(`/supplier-bills/${encodeURIComponent(id)}/approve`, {
    method: "POST",
  });
}

/** POST /supplier-bills/:id/query → the bill, queried with the supplier. 409 if it matches. */
export function queryBill(id: string) {
  return apiFetch<SupplierBill>(`/supplier-bills/${encodeURIComponent(id)}/query`, {
    method: "POST",
  });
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

/** POST /quote-requests → 201 with the request, numbered, sent to the suppliers chosen. */
export function createQuoteRequest(input: QuoteRequestInput) {
  return apiFetch<QuoteRequest>("/quote-requests", { method: "POST", body: input });
}

/** POST /quote-requests/:id/quotes → 201 with the request, its quotes scored again. */
export function recordQuote(requestId: string, input: QuoteInput) {
  return apiFetch<QuoteRequest>(`/quote-requests/${encodeURIComponent(requestId)}/quotes`, {
    method: "POST",
    body: input,
  });
}

/** POST /payment-runs → the bills paid. 409 if none are approved for payment. */
export function runPayments() {
  return apiFetch<PaymentRun>("/payment-runs", { method: "POST" });
}
