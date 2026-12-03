import type { Metadata } from "next";
import { StaffDirectory } from "@/components/staff/staff-directory";
import { StaffHeader } from "@/components/staff/staff-header";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage() {
  return (
    <>
      <StaffHeader />
      <StaffDirectory />
    </>
  );
}
