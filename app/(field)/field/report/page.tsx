import type { Metadata } from "next";
import { FieldReport } from "@/components/field/field-report";

export const metadata: Metadata = { title: "Daily site report" };

export default function FieldReportPage() {
  return <FieldReport />;
}
