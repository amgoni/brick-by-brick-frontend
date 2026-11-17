import type { Metadata } from "next";
import { CompanySettings } from "@/components/settings/settings-sections";

export const metadata: Metadata = { title: "Company profile" };

export default function CompanyProfilePage() {
  return <CompanySettings />;
}
