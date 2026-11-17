import type { Metadata } from "next";
import { ApprovalSettings } from "@/components/settings/settings-sections";

export const metadata: Metadata = { title: "Approval rules" };

export default function ApprovalRulesPage() {
  return <ApprovalSettings />;
}
