import type { Metadata } from "next";
import { Attendance } from "@/components/staff/attendance";

export const metadata: Metadata = { title: "Attendance today" };

export default function AttendancePage() {
  return <Attendance />;
}
