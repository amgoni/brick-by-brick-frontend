import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { getCashFlow, getReport, listReports, scheduleReport } from "@/lib/api/reports";
import type { ReportInfo, ReportKey } from "@/lib/api/types";

export const reportQueries = {
  all: () => ["reports"] as const,
  cashFlow: (months: number) =>
    queryOptions({
      queryKey: [...reportQueries.all(), "cash-flow", { months }],
      queryFn: ({ signal }) => getCashFlow({ months }, { signal }),
    }),
  catalogue: () =>
    queryOptions({
      queryKey: [...reportQueries.all(), "catalogue"],
      queryFn: ({ signal }) => listReports({ signal }),
    }),
  report: <K extends ReportKey>(key: K) =>
    queryOptions({
      queryKey: [...reportQueries.all(), "report", key],
      queryFn: ({ signal }) => getReport(key, { signal }),
    }),
};

export const useCashFlow = (months: number) => useSuspenseQuery(reportQueries.cashFlow(months));
export const useReportCatalogue = () => useSuspenseQuery(reportQueries.catalogue());
export const useReport = <K extends ReportKey>(key: K) =>
  useSuspenseQuery(reportQueries.report(key));

/** Email a report on Monday mornings, or stop. Low stakes: the switch flips at once. */
export function useScheduleReport() {
  const queryClient = useQueryClient();
  const key = reportQueries.catalogue().queryKey;
  return useMutation({
    mutationFn: ({ report, enabled }: { report: ReportKey; enabled: boolean }) =>
      scheduleReport(report, enabled),
    onMutate: async ({ report, enabled }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ReportInfo[]>(key);
      queryClient.setQueryData<ReportInfo[]>(key, (list) =>
        list?.map((entry) =>
          entry.key === report
            ? { ...entry, schedule: enabled ? { weekday: "monday", time: "07:00" } : null }
            : entry,
        ),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
