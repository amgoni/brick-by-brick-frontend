import type { Metadata } from "next";
import { ReportView } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Budget vs actual" };

export default function BudgetVsActualPage() {
  return <ReportView reportKey="budget-vs-actual" />;
}
