import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  addTask,
  getApprovalQueue,
  getFieldToday,
  requestMaterials,
  toggleClock,
  toggleTask,
} from "@/lib/api/field";
import type { FieldToday } from "@/lib/api/types";
import { refreshApprovalCounts } from "@/lib/queries/dashboard";
import { inventoryQueries } from "@/lib/queries/inventory";

export const fieldQueries = {
  all: () => ["field"] as const,
  today: (siteId: string | null) =>
    queryOptions({
      queryKey: [...fieldQueries.all(), "today", siteId],
      queryFn: ({ signal }) => getFieldToday(siteId, { signal }),
    }),
  approvals: () =>
    queryOptions({
      queryKey: [...fieldQueries.all(), "approvals"],
      queryFn: ({ signal }) => getApprovalQueue({ signal }),
    }),
};

export const useFieldToday = (siteId: string | null) =>
  useSuspenseQuery(fieldQueries.today(siteId));
export const useApprovalQueue = () => useSuspenseQuery(fieldQueries.approvals());

export function useToggleClock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: toggleClock,
    onSettled: () => queryClient.invalidateQueries({ queryKey: fieldQueries.all() }),
  });
}

/** Ticking a task is low stakes: it flips at once, and flips back if the server says no. */
export function useToggleTask(siteId: string | null) {
  const queryClient = useQueryClient();
  const key = fieldQueries.today(siteId).queryKey;
  return useMutation({
    mutationFn: toggleTask,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<FieldToday>(key);
      queryClient.setQueryData<FieldToday>(
        key,
        (today) =>
          today && {
            ...today,
            plan: today.plan.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
          },
      );
      return { previous };
    },
    onError: (_error, _id, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useAddTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addTask,
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...fieldQueries.all(), "today"] }),
  });
}

/** A request from site adds to what's waiting for approval everywhere. */
export function useRequestMaterials() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: requestMaterials,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: fieldQueries.all() }),
        queryClient.invalidateQueries({ queryKey: inventoryQueries.materialRequests().queryKey }),
        refreshApprovalCounts(queryClient),
      ]),
  });
}
