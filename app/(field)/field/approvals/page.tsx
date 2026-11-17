import type { Metadata } from "next";
import { FieldApprovals } from "@/components/field/field-approvals";

export const metadata: Metadata = { title: "Approvals" };

export default function FieldApprovalsPage() {
  return <FieldApprovals />;
}
