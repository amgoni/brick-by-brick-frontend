import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  blockSupplier,
  createSupplier,
  decideSupplier,
  getSupplier,
  listSuppliers,
} from "@/lib/api/suppliers";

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
};

export const useSuppliers = () => useSuspenseQuery(supplierQueries.list());

export const useSupplier = (id: string) => useSuspenseQuery(supplierQueries.detail(id));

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
