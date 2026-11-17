import type { Metadata } from "next";
import { QuoteRequests } from "@/components/suppliers/quote-requests";

export const metadata: Metadata = { title: "Quote requests" };

export default function QuoteRequestsPage() {
  return <QuoteRequests />;
}
