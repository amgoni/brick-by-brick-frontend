import type { Metadata } from "next";
import { UnitsSettings } from "@/components/settings/units-settings";

export const metadata: Metadata = { title: "Units of measure" };

export default function UnitsSettingsPage() {
  return <UnitsSettings />;
}
