import type { Metadata } from "next";
import { SalesPipeline } from "@/components/clients/sales-pipeline";

export const metadata: Metadata = { title: "Sales pipeline" };

export default function PipelinePage() {
  return <SalesPipeline />;
}
