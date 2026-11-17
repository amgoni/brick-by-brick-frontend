import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  createEquipment,
  getEquipment,
  listEquipment,
  listEquipmentLocations,
  logMaintenance,
  logUsage,
  moveEquipment,
  scheduleService,
} from "@/lib/api/equipment";
import type {
  Equipment,
  EquipmentDetail,
  MaintenanceInput,
  MoveEquipmentInput,
  ServiceInput,
  UsageInput,
} from "@/lib/api/types";
import { dashboardQueries } from "@/lib/queries/dashboard";

export const equipmentQueries = {
  all: () => ["equipment"] as const,
  list: () =>
    queryOptions({
      queryKey: [...equipmentQueries.all(), "list"],
      queryFn: ({ signal }) => listEquipment({ signal }),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: [...equipmentQueries.all(), "detail", id],
      queryFn: ({ signal }) => getEquipment(id, { signal }),
    }),
  locations: () =>
    queryOptions({
      queryKey: [...equipmentQueries.all(), "locations"],
      queryFn: ({ signal }) => listEquipmentLocations({ signal }),
    }),
};

export const useEquipmentList = () => useSuspenseQuery(equipmentQueries.list());

export const useEquipment = (id: string) => useSuspenseQuery(equipmentQueries.detail(id));

/**
 * Every write answers with the machine in full. It replaces the cached
 * detail, and its row in the register (a detail is a superset of a row), so
 * both change before the refetch lands. The dashboard refetches too: a
 * booked service or a breakdown changes what it flags.
 */
function useEquipmentWrite<Variables>(
  mutationFn: (variables: Variables) => Promise<EquipmentDetail>,
  mutationKey?: readonly string[],
) {
  const queryClient = useQueryClient();
  const listKey = equipmentQueries.list().queryKey;
  return useMutation({
    mutationKey,
    mutationFn,
    onSuccess: (item) => {
      queryClient.setQueryData(equipmentQueries.detail(item.id).queryKey, item);
      queryClient.setQueryData<Equipment[]>(listKey, (list) =>
        list?.some((entry) => entry.id === item.id)
          ? list.map((entry) => (entry.id === item.id ? item : entry))
          : list && [...list, item],
      );
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listKey }),
        queryClient.invalidateQueries({ queryKey: dashboardQueries.summary().queryKey }),
      ]),
  });
}

/** Lets the add-equipment drawer ask whether one is being added right now. */
export const CREATE_EQUIPMENT = ["equipment", "create"] as const;

export const useCreateEquipment = () => useEquipmentWrite(createEquipment, CREATE_EQUIPMENT);

export const useScheduleService = () =>
  useEquipmentWrite(({ id, input }: { id: string; input: ServiceInput }) =>
    scheduleService(id, input),
  );

export const useMoveEquipment = () =>
  useEquipmentWrite(({ id, input }: { id: string; input: MoveEquipmentInput }) =>
    moveEquipment(id, input),
  );

export const useLogUsage = () =>
  useEquipmentWrite(({ id, input }: { id: string; input: UsageInput }) => logUsage(id, input));

export const useLogMaintenance = () =>
  useEquipmentWrite(({ id, input }: { id: string; input: MaintenanceInput }) =>
    logMaintenance(id, input),
  );
