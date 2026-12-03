import type { Metadata } from "next";
import { SupplierDirectory } from "@/components/suppliers/supplier-directory";
import { SuppliersHeader } from "@/components/suppliers/suppliers-header";

export const metadata: Metadata = { title: "Suppliers" };

export default function SuppliersPage() {
  return (
    <>
      <SuppliersHeader />
      <SupplierDirectory />
    </>
  );
}
