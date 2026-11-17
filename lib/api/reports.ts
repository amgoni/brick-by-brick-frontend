import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  BudgetVsActualReport,
  CashFlowMonth,
  LabourCostReport,
  ReceivablesAgingReport,
  ReportInfo,
  ReportKey,
  SalesReport,
  StockValuationReport,
} from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

/** GET /reports/cash-flow?months= : oldest month first, ending with this one. */
export function getCashFlow(params: { months: number }, options?: Options) {
  return apiFetch<CashFlowMonth[]>("/reports/cash-flow", { ...options, query: params });
}

/** GET /reports: the catalogue, with which ones are emailed to you. */
export function listReports(options?: Options) {
  return apiFetch<ReportInfo[]>("/reports", options);
}

/** PUT /reports/:key/schedule → the report, emailed on Mondays at 07:00 or not. */
export function scheduleReport(key: ReportKey, enabled: boolean) {
  return apiFetch<ReportInfo>(`/reports/${key}/schedule`, { method: "PUT", body: { enabled } });
}

/** Each report's figures, worked out by the server from the other modules when asked. */
export interface ReportData {
  "budget-vs-actual": BudgetVsActualReport;
  "receivables-aging": ReceivablesAgingReport;
  "stock-valuation": StockValuationReport;
  "labour-cost": LabourCostReport;
  sales: SalesReport;
}

/** GET /reports/:key */
export function getReport<K extends ReportKey>(key: K, options?: Options) {
  return apiFetch<ReportData[K]>(`/reports/${key}`, options);
}
