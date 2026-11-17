import type { Metadata } from "next";
import { ReportView } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Stock valuation" };

export default function StockValuationPage() {
  return <ReportView reportKey="stock-valuation" />;
}
