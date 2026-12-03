import type { Metadata } from "next";
import { RolesList } from "@/components/access/roles-list";

export const metadata: Metadata = { title: "Roles" };

export default function RolesPage() {
  return <RolesList />;
}
