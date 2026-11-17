import type { Metadata } from "next";
import { ReportView } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Receivables aging" };

export default function ReceivablesAgingPage() {
  return <ReportView reportKey="receivables-aging" />;
}
