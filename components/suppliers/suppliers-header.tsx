"use client";

import { Plus } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { AddSupplierSheet } from "@/components/suppliers/add-supplier-sheet";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { findNavItem } from "@/lib/nav";

export function SuppliersHeader() {
  const [adding, setAdding] = useState(false);
  // The page stays mounted when it's left; the drawer shouldn't be open on return.
  useLayoutEffect(() => () => setAdding(false), []);

  return (
    <>
      <PageHeader
        title="Suppliers"
        description={findNavItem("/suppliers")?.description}
        actions={
          <>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus />
              Add supplier
            </Button>
          </>
        }
      />
      <AddSupplierSheet open={adding} onOpenChange={setAdding} />
    </>
  );
}
