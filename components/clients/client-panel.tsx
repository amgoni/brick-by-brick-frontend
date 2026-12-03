"use client";

import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { HardHat, ReceiptText, ScrollText } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { RecordDocuments } from "@/components/documents/document-list";
import { NotesPanel } from "@/components/notes/notes-panel";
import { QueryBoundary } from "@/components/data/query-boundary";
import { INVOICE_STATUS } from "@/components/invoices/invoice-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DescriptionItem, DescriptionList } from "@/components/ui/description-list";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import type { ClientDetail } from "@/lib/api/types";
import { formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { useClient } from "@/lib/queries/clients";
import { invoiceQueries } from "@/lib/queries/invoices";

export function ClientPanel({ id, showTitle = true }: { id: string; showTitle?: boolean }) {
  const { data: client } = useClient(id);
  return <PanelContent client={client} showTitle={showTitle} />;
}

export function ClientPanelSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 p-4.5">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-6 w-56" />
      {Array.from({ length: 3 }, (_, index) => (
        <Skeleton key={index} className="h-4 w-full" />
      ))}
      <Skeleton className="mt-2 h-16 w-full rounded-lg" />
      <Skeleton className="h-28 w-full rounded-lg" />
    </div>
  );
}

function PanelContent({ client, showTitle }: { client: ClientDetail; showTitle: boolean }) {
  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2.5 border-b border-line px-4.5 py-4">
        <div className="flex items-center justify-end gap-3">
          {client.overdue > 0 ? (
            <Badge tone="danger">{formatMoneyCompact(client.overdue)} overdue</Badge>
          ) : (
            <Badge tone="success">In good standing</Badge>
          )}
        </div>
        {showTitle && <h2 className="text-xl font-semibold">{client.name}</h2>}
        <DescriptionList termWidth="4.5rem">
          <DescriptionItem label="Contact">{client.contact ?? "Direct"}</DescriptionItem>
          <DescriptionItem label="Phone">
            {client.phone ? (
              <a
                href={`tel:${client.phone.replace(/\s/g, "")}`}
                className="tabular-nums hover:underline"
              >
                {client.phone}
              </a>
            ) : (
              "—"
            )}
          </DescriptionItem>
          <DescriptionItem label="Email">
            <a href={`mailto:${client.email}`} className="hover:underline">
              {client.email}
            </a>
          </DescriptionItem>
        </DescriptionList>
      </div>

      <dl className="grid grid-cols-3 border-b border-line">
        {[
          ["Contract", client.value],
          ["Paid", client.paid],
          ["Outstanding", client.outstanding],
        ].map(([label, amount]) => (
          <div key={label} className="min-w-0 border-line px-4.5 py-3.5 not-last:border-r">
            <dt className="text-sm text-ink-3">{label}</dt>
            <dd className="mt-0.5 font-semibold" title={formatMoney(amount as number)}>
              {formatMoneyCompact(amount as number)}
            </dd>
          </div>
        ))}
      </dl>

      {client.projects.length > 0 && (
        <section
          aria-labelledby={`${client.id}-projects`}
          className="border-b border-line px-4.5 py-3.5"
        >
          <h3 id={`${client.id}-projects`} className="text-sm text-ink-3">
            Projects
          </h3>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {client.projects.map((project) => (
              <li key={project.id}>
                <Link
                  href={`/projects/${project.id}`}
                  className="flex items-center gap-2 text-md font-medium hover:underline"
                >
                  <HardHat aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
                  {project.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-2 border-t border-line px-4.5 py-3.5">
        <Button size="sm" asChild>
          <Link href={`/invoices/new?client=${client.id}`}>
            <ReceiptText />
            New invoice
          </Link>
        </Button>
        <Statement client={client} />
      </div>

      <PanelSection title="Notes" id={`${client.id}-notes`}>
        <NotesPanel record={{ type: "client", id: client.id }} name={client.name} />
      </PanelSection>
      <PanelSection title="Documents" id={`${client.id}-documents`}>
        <RecordDocuments owner={{ type: "client", id: client.id }} name={client.name} />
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

function Statement({ client }: { client: ClientDetail }) {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => () => setOpen(false), []);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <ScrollText />
        Statement
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{client.name}</SheetTitle>
            <SheetDescription>Statement: every invoice, newest first</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <QueryBoundary fallback={<ListSkeleton rows={5} />}>
              <StatementLines clientId={client.id} />
            </QueryBoundary>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}

function StatementLines({ clientId }: { clientId: string }) {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage } = useSuspenseInfiniteQuery(
    invoiceQueries.list({ clientId }),
  );
  const invoices = data.pages.flatMap((page) => page.items);
  if (invoices.length === 0) return <p className="text-md text-ink-3">No invoices yet.</p>;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
        {invoices.map((invoice) => (
          <li key={invoice.id}>
            <Link
              href={`/invoices?invoice=${invoice.id}`}
              className="flex items-start justify-between gap-3 px-3.5 py-3 hover:bg-hover"
            >
              <span className="min-w-0">
                <span className="font-mono text-sm font-medium">{invoice.number}</span>
                <span className="block text-sm text-ink-3">
                  {invoice.reference} · issued {formatDate(invoice.issuedOn, "short")}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <span className="font-medium tabular-nums">{formatMoney(invoice.total)}</span>
                <Badge tone={INVOICE_STATUS[invoice.status].tone}>
                  {INVOICE_STATUS[invoice.status].label}
                </Badge>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {hasNextPage && (
        <Button size="sm" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          Load more
        </Button>
      )}
    </div>
  );
}
