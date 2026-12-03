"use client";

import { Plus } from "lucide-react";
import { RecordDocuments } from "@/components/documents/document-list";
import { NotesPanel } from "@/components/notes/notes-panel";
import { SupplierDecision } from "@/components/suppliers/supplier-actions";
import { formatOnTime, SupplierStatusBadge } from "@/components/suppliers/supplier-status";
import { Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DescriptionItem, DescriptionList } from "@/components/ui/description-list";
import { Skeleton } from "@/components/ui/skeleton";
import type { SupplierDetail } from "@/lib/api/types";
import { formatMoney, formatMoneyCompact, formatNumber } from "@/lib/format";
import { useSupplier } from "@/lib/queries/suppliers";
import { useUiStore } from "@/store/ui.store";

/** The selected supplier in full: the directory's side panel, and its drawer on a phone. */
export function SupplierPanel({ id, showTitle = true }: { id: string; showTitle?: boolean }) {
  const { data: supplier } = useSupplier(id);
  return <PanelContent supplier={supplier} showTitle={showTitle} />;
}

export function SupplierPanelSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 p-4.5">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-6 w-56" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="mt-2 h-16 w-full rounded-lg" />
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-4 w-full" />
      ))}
    </div>
  );
}

function PanelContent({ supplier, showTitle }: { supplier: SupplierDetail; showTitle: boolean }) {
  const openPurchaseOrder = useUiStore((state) => state.openPurchaseOrder);
  const now = new Date();
  const year = now.getFullYear();
  const blocked = supplier.status === "blocked";

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 border-b border-line px-4.5 py-4">
        <div className="flex items-center justify-between gap-3">
          <Tag>{supplier.category}</Tag>
          <SupplierStatusBadge status={supplier.status} />
        </div>
        {showTitle && <h2 className="text-lg font-semibold">{supplier.name}</h2>}
        {supplier.note && <p className="text-md text-ink-2">{supplier.note}</p>}
      </div>

      <dl className="grid grid-cols-3 border-b border-line">
        {[
          [
            `Spend ${year}`,
            formatMoneyCompact(supplier.spendThisYear),
            formatMoney(supplier.spendThisYear),
          ],
          ["Open orders", formatNumber(supplier.openOrders), undefined],
          ["On time", formatOnTime(supplier.onTimeRate), undefined],
        ].map(([label, value, exact]) => (
          <div key={label} className="min-w-0 border-line px-4.5 py-3.5 not-last:border-r">
            <dt className="text-sm text-ink-3">{label}</dt>
            <dd className="mt-0.5 font-semibold" title={exact}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <DescriptionList className="border-b border-line px-4.5 py-4" termWidth="5.5rem">
        <DescriptionItem label="Contact">{supplier.contact ?? "—"}</DescriptionItem>
        <DescriptionItem label="Phone">
          {supplier.phone ? (
            <a
              href={`tel:${supplier.phone.replace(/\s/g, "")}`}
              className="tabular-nums hover:underline"
            >
              {supplier.phone}
            </a>
          ) : (
            "—"
          )}
        </DescriptionItem>
        <DescriptionItem label="Email">
          {supplier.email ? (
            <a href={`mailto:${supplier.email}`} className="hover:underline">
              {supplier.email}
            </a>
          ) : (
            "—"
          )}
        </DescriptionItem>
        <DescriptionItem label="Terms">{supplier.paymentTerms}</DescriptionItem>
        <DescriptionItem label="Bank">
          {supplier.bankAccount ? (
            <>
              {supplier.bankAccount.bankName} ·{" "}
              <span className="tabular-nums">••••{supplier.bankAccount.last4}</span>
            </>
          ) : (
            "Not on file yet"
          )}
        </DescriptionItem>
      </DescriptionList>

      <div className="flex flex-wrap items-center gap-2 px-4.5 py-3.5">
        <Button
          size="sm"
          disabled={blocked}
          onClick={() => openPurchaseOrder({ supplierId: supplier.id })}
        >
          <Plus />
          New purchase order
        </Button>
        <SupplierDecision supplier={supplier} />
        {blocked && (
          <p className="w-full text-sm text-ink-3">
            Blocked suppliers can&rsquo;t be sent new orders.
          </p>
        )}
      </div>

      <PanelSection title="Notes" id={`${supplier.id}-notes`}>
        <NotesPanel record={{ type: "supplier", id: supplier.id }} name={supplier.name} />
      </PanelSection>
      <PanelSection title="Documents" id={`${supplier.id}-documents`}>
        <RecordDocuments owner={{ type: "supplier", id: supplier.id }} name={supplier.name} />
      </PanelSection>
    </div>
  );
}

function PanelSection({
  title,
  id,
  children,
}: {
  title: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-line px-4.5 py-4">
      <h3 id={id} className="text-md font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}
