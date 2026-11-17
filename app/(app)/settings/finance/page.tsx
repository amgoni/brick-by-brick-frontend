import type { Metadata } from "next";
import { FinanceSettingsSection } from "@/components/settings/settings-sections";

export const metadata: Metadata = { title: "Finance & tax" };

export default function FinancePage() {
  return <FinanceSettingsSection />;
}
