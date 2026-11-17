import type { Metadata } from "next";
import { Certifications } from "@/components/staff/certifications";

export const metadata: Metadata = { title: "Certifications" };

export default function CertificationsPage() {
  return <Certifications />;
}
