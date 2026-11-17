import type { Metadata } from "next";
import { ClientDirectory } from "@/components/clients/client-directory";

export const metadata: Metadata = { title: "Clients" };

export default function ClientsPage() {
  return <ClientDirectory />;
}
