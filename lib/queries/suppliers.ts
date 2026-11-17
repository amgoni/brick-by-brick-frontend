import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  approveBill,
  awardQuote,
  blockSupplier,
  createQuoteRequest,
  createSupplier,
  decideSupplier,
  getSupplier,
  listQuoteRequests,
  listSupplierBills,
  listSuppliers,
  queryBill,
  recordQuote,
  runPayments,
} from "@/lib/api/suppliers";
import type { QuoteInput, QuoteRequest, SupplierBill } from "@/lib/api/types";
import { refreshApprovalCounts } from "@/lib/queries/dashboard";
import { inventoryQueries } from "@/lib/queries/inventory";

export const supplierQueries = {
  all: () => ["suppliers"] as const,
  list: () =>
    queryOptions({
      queryKey: [...supplierQueries.all(), "list"],
      queryFn: ({ signal }) => listSuppliers({ signal }),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: [...supplierQueries.all(), "detail", id],
      queryFn: ({ signal }) => getSupplier(id, { signal }),
    }),
  quoteRequests: () =>
    queryOptions({
      queryKey: [...supplierQueries.all(), "quote-requests"],
      queryFn: ({ signal }) => listQuoteRequests({ signal }),
    }),
  bills: () =>
    queryOptions({
      queryKey: [...supplierQueries.all(), "bills"],
      queryFn: ({ signal }) => listSupplierBills({ signal }),
    }),
};

export const useSuppliers = () => useSuspenseQuery(supplierQueries.list());

export const useSupplier = (id: string) => useSuspenseQuery(supplierQueries.detail(id));

export const useQuoteRequests = () => useSuspenseQuery(supplierQueries.quoteRequests());

export const useSupplierBills = () => useSuspenseQuery(supplierQueries.bills());

/** Put an updated record into a cached list in place, so the row changes before the refetch lands. */
function replaceIn<T extends { id: string }>(list: T[] | undefined, updated: T) {
  return list?.map((entry) => (entry.id === updated.id ? updated : entry));
}

/** Add a supplier. It goes into the cache straight away, and the list refetches to take it in. */
export function useCreateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSupplier,
    onSuccess: (supplier) => {
      queryClient.setQueryData(supplierQueries.detail(supplier.id).queryKey, supplier);
      void queryClient.invalidateQueries({ queryKey: supplierQueries.list().queryKey });
    },
  });
}

/**
 * Award a quote. It drafts a purchase order, which adds to what's waiting for
 * approval when it's over the threshold, and to the supplier's open orders.
 */
export function useAwardQuote() {
  const queryClient = useQueryClient();
  const listKey = supplierQueries.quoteRequests().queryKey;
  return useMutation({
    mutationFn: ({ requestId, quoteId }: { requestId: string; quoteId: string }) =>
      awardQuote(requestId, quoteId),
    onSuccess: (request) =>
      queryClient.setQueryData<QuoteRequest[]>(listKey, (list) => replaceIn(list, request)),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listKey }),
        queryClient.invalidateQueries({ queryKey: supplierQueries.list().queryKey }),
        queryClient.invalidateQueries({ queryKey: inventoryQueries.purchaseOrders().queryKey }),
        refreshApprovalCounts(queryClient),
      ]),
  });
}

/** Approve a bill for payment, or query it with the supplier. Both wait for the server. */
export function useBillAction() {
  const queryClient = useQueryClient();
  const listKey = supplierQueries.bills().queryKey;
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "query" }) =>
      action === "approve" ? approveBill(id) : queryBill(id),
    onSuccess: (bill) =>
      queryClient.setQueryData<SupplierBill[]>(listKey, (list) => replaceIn(list, bill)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
}

/**
 * Approve, block or unblock a supplier. The answer replaces its detail; the
 * list refetches, and so do the order form's suppliers (the same list).
 */
export function useSupplierDecision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: string;
      action: "approve" | "block" | "unblock";
      reason?: string;
    }) => (action === "block" ? blockSupplier(id, reason ?? "") : decideSupplier(id, action)),
    onSuccess: (supplier) =>
      queryClient.setQueryData(supplierQueries.detail(supplier.id).queryKey, supplier),
    onSettled: () => queryClient.invalidateQueries({ queryKey: supplierQueries.list().queryKey }),
  });
}

/** Lets the request-quotes drawer ask whether one is being sent right now. */
export const CREATE_QUOTE_REQUEST = ["suppliers", "create-quote-request"];

export function useCreateQuoteRequest() {
  const queryClient = useQueryClient();
  const listKey = supplierQueries.quoteRequests().queryKey;
  return useMutation({
    mutationKey: CREATE_QUOTE_REQUEST,
    mutationFn: createQuoteRequest,
    onSuccess: (request) =>
      queryClient.setQueryData<QuoteRequest[]>(listKey, (list) => list && [request, ...list]),
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
}

export function useRecordQuote() {
  const queryClient = useQueryClient();
  const listKey = supplierQueries.quoteRequests().queryKey;
  return useMutation({
    mutationFn: ({ requestId, input }: { requestId: string; input: QuoteInput }) =>
      recordQuote(requestId, input),
    onSuccess: (request) =>
      queryClient.setQueryData<QuoteRequest[]>(listKey, (list) => replaceIn(list, request)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
}

/** Pay everything approved for payment: the paid bills replace theirs in the list. */
export function useRunPayments() {
  const queryClient = useQueryClient();
  const listKey = supplierQueries.bills().queryKey;
  return useMutation({
    mutationFn: runPayments,
    onSuccess: (run) =>
      queryClient.setQueryData<SupplierBill[]>(listKey, (list) =>
        list?.map((bill) => run.bills.find((paid) => paid.id === bill.id) ?? bill),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
}
