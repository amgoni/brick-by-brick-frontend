import { ClientsHeader, ClientsTabs } from "@/components/clients/clients-header";

/* The directory and the sales pipeline share this frame; each is its own page. */
export default function ClientsLayout({ children }: LayoutProps<"/clients">) {
  return (
    <>
      <ClientsHeader />
      <ClientsTabs />
      {children}
    </>
  );
}
