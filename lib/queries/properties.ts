import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  listDevelopments,
  listUnits,
  releaseUnit,
  reserveUnit,
  sellUnit,
} from "@/lib/api/properties";
import type { PropertyUnit, ReserveInput, SellInput } from "@/lib/api/types";
import { clientQueries } from "@/lib/queries/clients";
import { dashboardQueries } from "@/lib/queries/dashboard";

export const propertyQueries = {
  all: () => ["properties"] as const,
  developments: () =>
    queryOptions({
      queryKey: [...propertyQueries.all(), "developments"],
      queryFn: ({ signal }) => listDevelopments({ signal }),
    }),
  units: (developmentId: string) =>
    queryOptions({
      queryKey: [...propertyQueries.all(), "units", developmentId],
      queryFn: ({ signal }) => listUnits(developmentId, { signal }),
    }),
};

export const useDevelopments = () => useSuspenseQuery(propertyQueries.developments());
export const useUnits = (developmentId: string) =>
  useSuspenseQuery(propertyQueries.units(developmentId));

type UnitAction =
  | { action: "reserve"; id: string; input: ReserveInput }
  | { action: "release"; id: string }
  | { action: "sell"; id: string; input: SellInput };

/**
 * Reserve, release or sell a unit. The answer replaces it on its stacking
 * plan straight away; the developments' counts, the dashboard's sales card
 * and the clients (what each one holds) refetch.
 */
export function useUnitAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: UnitAction) => {
      switch (request.action) {
        case "reserve":
          return reserveUnit(request.id, request.input);
        case "release":
          return releaseUnit(request.id);
        default:
          return sellUnit(request.id, request.input);
      }
    },
    onSuccess: (unit) =>
      queryClient.setQueryData<PropertyUnit[]>(
        propertyQueries.units(unit.developmentId).queryKey,
        (units) => units?.map((entry) => (entry.id === unit.id ? unit : entry)),
      ),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: propertyQueries.all() }),
        queryClient.invalidateQueries({ queryKey: dashboardQueries.summary().queryKey }),
        queryClient.invalidateQueries({ queryKey: clientQueries.all() }),
      ]),
  });
}
