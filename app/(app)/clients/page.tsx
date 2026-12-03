import type { Metadata } from "next";
import { ClientDirectory } from "@/components/clients/client-directory";
import { ClientsHeader } from "@/components/clients/clients-header";

export const metadata: Metadata = { title: "Clients" };

export default function ClientsPage() {
  return (
    <>
      <ClientsHeader />
      <ClientDirectory />
    </>
  );
}
