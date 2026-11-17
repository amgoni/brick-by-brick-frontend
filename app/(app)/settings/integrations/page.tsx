import type { Metadata } from "next";
import { IntegrationSettings } from "@/components/settings/settings-sections";

export const metadata: Metadata = { title: "Integrations" };

export default function IntegrationsPage() {
  return <IntegrationSettings />;
}
