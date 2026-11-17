import type { Metadata } from "next";
import { Timesheets } from "@/components/staff/timesheets";

export const metadata: Metadata = { title: "Timesheets" };

export default function TimesheetsPage() {
  return <Timesheets />;
}
