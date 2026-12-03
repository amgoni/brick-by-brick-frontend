import type { Metadata } from "next";
import { UsersList } from "@/components/access/users-list";

export const metadata: Metadata = { title: "Users" };

export default function UsersPage() {
  return <UsersList />;
}
