"use client";

import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import {
  Building2,
  CalendarDays,
  HardHat,
  Mail,
  NotebookPen,
  Phone,
  Receipt,
  ReceiptText,
  ScrollText,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { CLIENT_KINDS } from "@/components/clients/clients-header";
import { LIMITS } from "@/components/clients/client-rules";
import { QueryBoundary } from "@/components/data/query-boundary";
import { INVOICE_STATUS } from "@/components/invoices/invoice-status";
import { Badge, Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DescriptionItem, DescriptionList } from "@/components/ui/description-list";
import { Field } from "@/components/ui/field";
import { Segmented, SegmentedItem } from "@/components/ui/segmented";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { ActivityInput, ClientActivityKind, ClientDetail, ClientLink } from "@/lib/api/types";
import { formatDate, formatDateTime, formatMoney, formatMoneyCompact } from "@/lib/format";
import { useClient, useLogActivity } from "@/lib/queries/clients";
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

const ACTIVITY: Record<ClientActivityKind, { label: string; icon: LucideIcon }> = {
  call: { label: "Call", icon: Phone },
  email: { label: "Email", icon: Mail },
  meeting: { label: "Meeting", icon: CalendarDays },
  note: { label: "Note", icon: NotebookPen },
  invoice: { label: "Invoice", icon: Receipt },
  payment: { label: "Payment", icon: Wallet },
};

const LOGGABLE: ActivityInput["kind"][] = ["call", "email", "meeting", "note"];

/** A project opens its page; a unit opens its development's stacking plan on it. */
export const linkHref = (link: ClientLink) =>
  link.kind === "project"
    ? `/projects/${link.id}`
    : `/properties?development=${link.developmentId}&unit=${link.id}`;

function PanelContent({ client, showTitle }: { client: ClientDetail; showTitle: boolean }) {
  const buyer = client.kind === "buyer";
  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2.5 border-b border-line px-4.5 py-4">
        <div className="flex items-center justify-between gap-3">
          <Tag>{CLIENT_KINDS[client.kind].label}</Tag>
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
          [buyer ? "Purchase" : "Contract", client.value],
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

      {client.links.length > 0 && (
        <section
          aria-labelledby={`${client.id}-links`}
          className="border-b border-line px-4.5 py-3.5"
        >
          <h3 id={`${client.id}-links`} className="text-sm text-ink-3">
            Linked
          </h3>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {client.links.map((link) => {
              const Icon = link.kind === "project" ? HardHat : Building2;
              return (
                <li key={link.id}>
                  <Link
                    href={linkHref(link)}
                    className="flex items-center gap-2 text-md font-medium hover:underline"
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
                    {link.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <LogActivity client={client} />

      <section aria-labelledby={`${client.id}-timeline`} className="px-4.5 py-3.5">
        <h3 id={`${client.id}-timeline`} className="text-sm text-ink-3">
          Timeline
        </h3>
        {client.activity.length === 0 ? (
          <p className="mt-1.5 text-md text-ink-3">Nothing yet.</p>
        ) : (
          <ol className="mt-2 flex flex-col gap-3">
            {client.activity.slice(0, 12).map((entry) => {
              const { label, icon: Icon } = ACTIVITY[entry.kind];
              return (
                <li key={entry.id} className="flex gap-3">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-line text-ink-3">
                    <Icon aria-hidden="true" className="size-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-md">
                      <span className="font-medium">{label}</span> · {entry.summary}
                    </div>
                    <div className="text-sm text-ink-3">
                      {formatDateTime(entry.at)}
                      {entry.by && ` · ${entry.by.name}`}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="flex flex-wrap gap-2 border-t border-line px-4.5 py-3.5">
        <Button size="sm" asChild>
          <Link href={`/invoices/new?client=${client.id}`}>
            <ReceiptText />
            New invoice
          </Link>
        </Button>
        <Statement client={client} />
      </div>
    </div>
  );
}

/** Something to remember about a client: a call, an email, a meeting, a note. */
function LogActivity({ client }: { client: ClientDetail }) {
  const log = useLogActivity();
  const [kind, setKind] = useState<ActivityInput["kind"]>("call");
  const [summary, setSummary] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!summary.trim()) {
      setError("Say what was discussed or agreed.");
      return;
    }
    log.mutate(
      { id: client.id, input: { kind, summary: summary.trim() } },
      {
        onSuccess: () => {
          setSummary("");
          toast.success(`${ACTIVITY[kind].label} logged`, { description: client.name });
        },
        onError: (failure) =>
          setError(failure instanceof ApiError ? failure.message : "It wasn't saved. Try again."),
      },
    );
  };

  return (
    <section
      aria-labelledby={`${client.id}-log`}
      className="flex flex-col gap-2.5 border-b border-line px-4.5 py-3.5"
    >
      <h3 id={`${client.id}-log`} className="text-sm text-ink-3">
        Log activity
      </h3>
      <Segmented
        value={kind}
        onValueChange={(value) => setKind(value as ActivityInput["kind"])}
        aria-labelledby={`${client.id}-log`}
      >
        {LOGGABLE.map((value) => (
          <SegmentedItem key={value} value={value}>
            {ACTIVITY[value].label}
          </SegmentedItem>
        ))}
      </Segmented>
      <Field label="What was discussed or agreed" error={error ?? undefined}>
        <Textarea
          rows={2}
          value={summary}
          maxLength={LIMITS.activity}
          onChange={(event) => {
            setSummary(event.target.value);
            setError(null);
          }}
        />
      </Field>
      <div className="flex justify-end">
        <Button size="sm" loading={log.isPending} onClick={save}>
          Save to timeline
        </Button>
      </div>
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
