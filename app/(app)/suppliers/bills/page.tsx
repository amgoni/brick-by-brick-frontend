import type { Metadata } from "next";
import { SupplierBills } from "@/components/suppliers/supplier-bills";

export const metadata: Metadata = { title: "Bills to pay" };

export default function SupplierBillsPage() {
  return <SupplierBills />;
}
