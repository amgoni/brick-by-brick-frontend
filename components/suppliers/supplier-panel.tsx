"use client";

import { FileCheck2, FileWarning, Plus } from "lucide-react";
import { SupplierDecision, SupplierStatement } from "@/components/suppliers/supplier-actions";
import {
  documentState,
  DOCUMENT_KINDS,
  formatOnTime,
  SupplierStatusBadge,
} from "@/components/suppliers/supplier-status";
import { Badge, Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DescriptionItem, DescriptionList } from "@/components/ui/description-list";
import { Skeleton } from "@/components/ui/skeleton";
import type { SupplierDetail } from "@/lib/api/types";
import { cn } from "@/lib/cn";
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

      <section aria-labelledby={`${supplier.id}-documents`} className="border-b border-line">
        <h3 id={`${supplier.id}-documents`} className="px-4.5 pt-3.5 pb-1 text-md font-semibold">
          Compliance documents
        </h3>
        <ul>
          {DOCUMENT_KINDS.map(({ kind, label }) => {
            const state = documentState(
              supplier.documents.find((document) => document.kind === kind),
              now,
            );
            const fine = state.tone === "success";
            const Icon = fine ? FileCheck2 : FileWarning;
            return (
              <li key={kind} className="flex items-center gap-3 px-4.5 py-2.5">
                <Icon
                  aria-hidden="true"
                  className={cn("size-4 shrink-0", fine ? "text-ink-3" : "text-warning")}
                />
                <span className="min-w-0 flex-1 text-md">{label}</span>
                <Badge tone={state.tone}>{state.label}</Badge>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-2 px-4.5 py-3.5">
        <Button
          size="sm"
          disabled={blocked}
          onClick={() => openPurchaseOrder({ supplierId: supplier.id })}
        >
          <Plus />
          New purchase order
        </Button>
        <SupplierStatement supplier={supplier} />
        <SupplierDecision supplier={supplier} />
        {blocked && (
          <p className="w-full text-sm text-ink-3">
            Blocked suppliers can&rsquo;t be sent new orders.
          </p>
        )}
      </div>
    </div>
  );
}
