import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { UnitInput } from "@/lib/api/types";
import { createUnit, deleteUnit, listUnits, updateUnit } from "@/lib/api/units";
import { accessQueries } from "@/lib/queries/access";
import { inventoryQueries } from "@/lib/queries/inventory";

export const unitQueries = {
  all: () => ["units"] as const,
  list: () =>
    queryOptions({
      queryKey: [...unitQueries.all(), "list"],
      queryFn: ({ signal }) => listUnits({ signal }),
    }),
};

export const useUnits = () => useSuspenseQuery(unitQueries.list());

/**
 * Any change to a unit: the list refetches, stock shows the new symbol, and
 * the change is in the audit log.
 */
function useUnitWrite<Variables, Result>(mutationFn: (variables: Variables) => Promise<Result>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: unitQueries.all() }),
        queryClient.invalidateQueries({ queryKey: inventoryQueries.all() }),
        queryClient.invalidateQueries({ queryKey: accessQueries.audit().queryKey }),
      ]),
  });
}

export const useCreateUnit = () => useUnitWrite((input: UnitInput) => createUnit(input));

export const useUpdateUnit = () =>
  useUnitWrite(({ id, input }: { id: string; input: UnitInput }) => updateUnit(id, input));

export const useDeleteUnit = () => useUnitWrite((id: string) => deleteUnit(id));
