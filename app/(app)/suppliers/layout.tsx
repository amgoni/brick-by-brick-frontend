import { SuppliersHeader, SuppliersTabs } from "@/components/suppliers/suppliers-header";

/*
 * The three tabs of Suppliers share this frame. Each is its own page, so a
 * link can open straight onto the bills waiting to be paid.
 */
export default function SuppliersLayout({ children }: LayoutProps<"/suppliers">) {
  return (
    <>
      <SuppliersHeader />
      <SuppliersTabs />
      {children}
    </>
  );
}
