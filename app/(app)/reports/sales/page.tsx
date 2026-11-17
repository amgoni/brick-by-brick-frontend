import type { Metadata } from "next";
import { ReportView } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Sales by development" };

export default function SalesReportPage() {
  return <ReportView reportKey="sales" />;
}
