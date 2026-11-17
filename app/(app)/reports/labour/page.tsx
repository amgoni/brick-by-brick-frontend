import type { Metadata } from "next";
import { ReportView } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Labour cost by site" };

export default function LabourCostPage() {
  return <ReportView reportKey="labour-cost" />;
}
