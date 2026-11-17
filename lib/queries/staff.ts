import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  addPerson,
  approvePendingTimesheets,
  approveTimesheet,
  getAttendanceToday,
  listCertifications,
  listStaff,
  listTimesheets,
  listWorkplaces,
  queryTimesheet,
  recordCertification,
  sendCertificationReminders,
} from "@/lib/api/staff";
import type { Certification, Timesheet } from "@/lib/api/types";
import { dashboardQueries, refreshApprovalCounts } from "@/lib/queries/dashboard";
import { peopleQueries } from "@/lib/queries/people";

export const staffQueries = {
  all: () => ["staff"] as const,
  directory: () =>
    queryOptions({
      queryKey: [...staffQueries.all(), "directory"],
      queryFn: ({ signal }) => listStaff({ signal }),
    }),
  workplaces: () =>
    queryOptions({
      queryKey: [...staffQueries.all(), "workplaces"],
      queryFn: ({ signal }) => listWorkplaces({ signal }),
      staleTime: 5 * 60_000,
    }),
  attendance: () =>
    queryOptions({
      queryKey: [...staffQueries.all(), "attendance"],
      queryFn: ({ signal }) => getAttendanceToday({ signal }),
      // Clock-ins keep coming during the morning.
      refetchInterval: 60_000,
    }),
  timesheets: () =>
    queryOptions({
      queryKey: [...staffQueries.all(), "timesheets"],
      queryFn: ({ signal }) => listTimesheets({ signal }),
    }),
  certifications: () =>
    queryOptions({
      queryKey: [...staffQueries.all(), "certifications"],
      queryFn: ({ signal }) => listCertifications({ signal }),
    }),
};

export const useStaff = () => useSuspenseQuery(staffQueries.directory());
export const useAttendanceToday = () => useSuspenseQuery(staffQueries.attendance());
export const useTimesheets = () => useSuspenseQuery(staffQueries.timesheets());
export const useCertifications = () => useSuspenseQuery(staffQueries.certifications());

/** Lets the add-person drawer ask whether one is being added right now. */
export const ADD_PERSON = ["staff", "add-person"] as const;

/** Add someone. The pickers elsewhere (People) refetch too: they list the same people. */
export function useAddPerson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ADD_PERSON,
    mutationFn: addPerson,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: staffQueries.directory().queryKey }),
        queryClient.invalidateQueries({ queryKey: peopleQueries.all() }),
      ]),
  });
}

function replaceIn<T extends { id: string }>(list: T[] | undefined, updated: T[]) {
  return list?.map((entry) => updated.find((next) => next.id === entry.id) ?? entry);
}

/**
 * Approve a timesheet, or query it with a reason. Either takes it off what's
 * waiting, so the counts in the navigation and on the dashboard refetch.
 */
export function useTimesheetDecision() {
  const queryClient = useQueryClient();
  const listKey = staffQueries.timesheets().queryKey;
  return useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: string;
      action: "approve" | "query";
      reason?: string;
    }) => (action === "approve" ? approveTimesheet(id) : queryTimesheet(id, reason ?? "")),
    onSuccess: (timesheet) =>
      queryClient.setQueryData<Timesheet[]>(listKey, (list) => replaceIn(list, [timesheet])),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listKey }),
        refreshApprovalCounts(queryClient),
      ]),
  });
}

export function useApprovePendingTimesheets() {
  const queryClient = useQueryClient();
  const listKey = staffQueries.timesheets().queryKey;
  return useMutation({
    mutationFn: approvePendingTimesheets,
    onSuccess: (approved) =>
      queryClient.setQueryData<Timesheet[]>(listKey, (list) => replaceIn(list, approved)),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listKey }),
        refreshApprovalCounts(queryClient),
      ]),
  });
}

/** A certificate recorded or renewed changes what the dashboard says is expiring. */
export function useRecordCertification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recordCertification,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: staffQueries.certifications().queryKey }),
        queryClient.invalidateQueries({ queryKey: dashboardQueries.summary().queryKey }),
      ]),
  });
}

export function useSendReminders() {
  const queryClient = useQueryClient();
  const listKey = staffQueries.certifications().queryKey;
  return useMutation({
    mutationFn: sendCertificationReminders,
    onSuccess: ({ certifications }) =>
      queryClient.setQueryData<Certification[]>(listKey, (list) => replaceIn(list, certifications)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
}
