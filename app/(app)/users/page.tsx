import type { Metadata } from "next";
import { RolesEditor } from "@/components/access/roles-editor";

export const metadata: Metadata = { title: "Roles & permissions" };

export default function RolesPage() {
  return <RolesEditor />;
}
