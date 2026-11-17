import type { Metadata } from "next";
import { AuditLog } from "@/components/access/users-list";

export const metadata: Metadata = { title: "Audit log" };

export default function AuditPage() {
  return <AuditLog />;
}
