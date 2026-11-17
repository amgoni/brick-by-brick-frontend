import type { Metadata } from "next";
import { SecuritySettingsSection } from "@/components/settings/settings-sections";

export const metadata: Metadata = { title: "Security" };

export default function SecurityPage() {
  return <SecuritySettingsSection />;
}
