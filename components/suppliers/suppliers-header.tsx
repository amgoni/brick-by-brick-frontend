"use client";

import { FileQuestion, Plus } from "lucide-react";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { AddSupplierSheet } from "@/components/suppliers/add-supplier-sheet";
import { RequestQuotesSheet } from "@/components/suppliers/request-quotes-sheet";
import { Count } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { TabNav, TabNavLink } from "@/components/ui/tabs";
import { useQuoteRequests, useSupplierBills } from "@/lib/queries/suppliers";

export function SuppliersHeader() {
  const [adding, setAdding] = useState(false);
  const [requesting, setRequesting] = useState(false);
  // The page stays mounted when it's left; the drawers shouldn't be open on return.
  useLayoutEffect(
    () => () => {
      setAdding(false);
      setRequesting(false);
    },
    [],
  );

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Vendors, quotes and supplier bills. A bill is matched to its order and what was delivered before anyone pays it."
        actions={
          <>
            <Button onClick={() => setRequesting(true)}>
              <FileQuestion />
              Request quotes
            </Button>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus />
              Add supplier
            </Button>
          </>
        }
      />
      <AddSupplierSheet open={adding} onOpenChange={setAdding} />
      <RequestQuotesSheet open={requesting} onOpenChange={setRequesting} />
    </>
  );
}

const TABS = [
  { href: "/suppliers", label: "Suppliers" },
  { href: "/suppliers/quotes", label: "Quote requests", waiting: "quotes" },
  { href: "/suppliers/bills", label: "Bills to pay", waiting: "bills" },
] as const;

/**
 * Each tab is a page. Quote requests counts the ones ready to award; Bills to
 * pay, the bills that need someone: to approve, or on hold.
 */
export function SuppliersTabs() {
  const pathname = usePathname();
  return (
    <TabNav aria-label="Procurement sections">
      {TABS.map((tab) => (
        <TabNavLink key={tab.href} href={tab.href} active={pathname === tab.href}>
          {tab.label}
          {"waiting" in tab && (
            <QueryBoundary fallback={null} errorFallback={() => null}>
              {tab.waiting === "quotes" ? <ReadyQuotes /> : <BillsWaiting />}
            </QueryBoundary>
          )}
        </TabNavLink>
      ))}
    </TabNav>
  );
}

function Waiting({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <>
      <Count value={count} />
      <span className="sr-only"> waiting</span>
    </>
  );
}

function ReadyQuotes() {
  const { data } = useQuoteRequests();
  return <Waiting count={data.filter((request) => request.status === "ready").length} />;
}

function BillsWaiting() {
  const { data } = useSupplierBills();
  return (
    <Waiting
      count={
        data.filter((bill) => bill.status === "to_approve" || bill.status === "on_hold").length
      }
    />
  );
}
