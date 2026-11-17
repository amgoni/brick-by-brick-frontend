"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { FileQuestion, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  QUOTE_REQUEST_STATUS,
  SUPPLIER_STATUS,
  formatOnTime,
} from "@/components/suppliers/supplier-status";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { PurchasingSettings, Quote, QuoteRequest } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import {
  daysBetween,
  formatCount,
  formatDate,
  formatMoney,
  formatMoneyCompact,
  formatNumber,
} from "@/lib/format";
import { inventoryQueries } from "@/lib/queries/inventory";
import {
  supplierQueries,
  useAwardQuote,
  useRecordQuote,
  useSuppliers,
} from "@/lib/queries/suppliers";
import {
  toQuoteInput,
  validateQuote,
  type QuoteDraft,
  type QuoteErrors,
} from "@/components/suppliers/supplier-rules";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { MoneyInput, NumberInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

/** The Quote requests tab: the ones ready to award, compared side by side; then the rest. */
export function QuoteRequests() {
  return (
    <QueryBoundary fallback={<QuotesSkeleton />}>
      <QuoteRequestList />
    </QueryBoundary>
  );
}

function QuotesSkeleton() {
  return (
    <>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-96 max-w-full" />
        </CardHeader>
        <div className="grid gap-3.5 p-4.5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-56 rounded-xl" />
          ))}
        </div>
      </Card>
      <Card>
        <TableSkeleton rows={2} columns={5} />
      </Card>
    </>
  );
}

/** "Long-span aluminium roofing 0.55mm × 2,400 m²" */
const describe = (request: QuoteRequest) =>
  `${request.description} × ${formatNumber(request.quantity)} ${request.unit}`;

function QuoteRequestList() {
  const [{ data: requests }, { data: settings }] = useSuspenseQueries({
    queries: [supplierQueries.quoteRequests(), inventoryQueries.purchasingSettings()],
  });
  const ready = requests.filter((request) => request.status === "ready");
  const others = requests.filter((request) => request.status !== "ready");
  /*
   * The dialog lives here, not in the request's card: once the award goes
   * through, the request isn't "ready" any more and its card goes, but the
   * dialog still has to close and say what happened.
   */
  const [awarding, setAwarding] = useState<Awarding | null>(null);
  // Here too: recording the last quote moves a request from the table to the cards.
  const [recording, setRecording] = useState<QuoteRequest | null>(null);
  // The page stays mounted when it's left; the dialogs shouldn't be open on return.
  useLayoutEffect(
    () => () => {
      setAwarding(null);
      setRecording(null);
    },
    [],
  );

  return (
    <>
      {ready.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileQuestion />}
            title="Nothing to award"
            description="A quote request shows here to be compared once its quotes are in."
          />
        </Card>
      ) : (
        ready.map((request) => (
          <ReadyRequest
            key={request.id}
            request={request}
            onAward={(quote) => setAwarding({ request, quote })}
            onRecord={() => setRecording(request)}
          />
        ))
      )}
      {others.length > 0 && <OtherRequests requests={others} onRecord={setRecording} />}
      <AwardDialog awarding={awarding} settings={settings} onClose={() => setAwarding(null)} />
      <RecordQuoteDialog
        request={recording}
        settings={settings}
        onClose={() => setRecording(null)}
      />
    </>
  );
}

/** The quote being awarded, and the request it answers. */
interface Awarding {
  request: QuoteRequest;
  quote: Quote;
}

function ReadyRequest({
  request,
  onAward,
  onRecord,
}: {
  request: QuoteRequest;
  onAward: (quote: Quote) => void;
  onRecord: () => void;
}) {
  const closed = daysBetween(request.closesOn, new Date()) > 0;

  return (
    <Card aria-labelledby={`${request.id}-title`}>
      <CardHeader>
        <CardTitle id={`${request.id}-title`} className="flex flex-wrap items-baseline gap-x-2.5">
          <span className="font-mono text-sm font-normal text-ink-3">{request.code}</span>
          {describe(request)}
        </CardTitle>
        <CardDescription>
          {[
            `For ${request.project?.name ?? "every site"}`,
            `deliver by ${formatDate(request.neededBy, "short")}`,
            `${request.quotes.length} of ${request.invited.length} quotes in`,
            closed ? `closed ${formatDate(request.closesOn, "short")}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </CardDescription>
        <CardAction>
          <Badge tone={QUOTE_REQUEST_STATUS[request.status].tone}>
            {QUOTE_REQUEST_STATUS[request.status].label}
          </Badge>
          <Button size="sm" onClick={onRecord}>
            <Plus />
            Record a quote
          </Button>
        </CardAction>
      </CardHeader>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(17.5rem,100%),1fr))] gap-3.5 p-4.5">
        {request.quotes.map((quote) => (
          <QuoteCard
            key={quote.id}
            quote={quote}
            unit={request.unit}
            onAward={() => onAward(quote)}
          />
        ))}
      </div>
      <p className="px-4.5 pb-4.5 text-sm text-ink-3">
        Best value weighs price (60%), delivery time (20%) and the supplier&rsquo;s on-time record
        (20%). The lowest price isn&rsquo;t always the pick.
      </p>
    </Card>
  );
}

/** "Approved supplier · 97% on time", "Under review · no deliveries yet" */
function standing(quote: Quote): string {
  const status =
    quote.supplierStatus === "approved"
      ? "Approved supplier"
      : SUPPLIER_STATUS[quote.supplierStatus].label;
  const record =
    quote.onTimeRate === null ? "no deliveries yet" : `${formatOnTime(quote.onTimeRate)} on time`;
  return `${status} · ${record}`;
}

function QuoteCard({ quote, unit, onAward }: { quote: Quote; unit: string; onAward: () => void }) {
  const blocked = quote.supplierStatus === "blocked";
  return (
    <article
      aria-label={quote.supplier.name}
      className={cn(
        "flex flex-col gap-3.5 rounded-xl border p-4",
        quote.bestValue ? "border-accent inset-ring inset-ring-accent" : "border-line",
      )}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="font-semibold">{quote.supplier.name}</div>
          <div className="text-sm text-ink-3">{standing(quote)}</div>
        </div>
        {quote.bestValue && <Badge tone="info">Best value</Badge>}
      </div>
      {/* A lone headline figure: proportional digits. */}
      <div className="text-2xl font-semibold" title={formatMoney(quote.total)}>
        {formatMoney(quote.total)}
      </div>
      <dl className="flex flex-col text-md">
        {[
          ["Unit price", `${formatMoney(quote.unitPrice)} / ${unit}`],
          ["Delivery", formatCount(quote.leadTimeDays, "day")],
          ["Payment terms", quote.paymentTerms],
          ["On-time record", formatOnTime(quote.onTimeRate)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between gap-3 border-b border-line py-1.5 last:border-b-0"
          >
            <dt className="text-ink-3">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Button className="mt-auto" disabled={blocked} onClick={onAward}>
        {blocked ? "Supplier blocked" : "Award & draft PO"}
      </Button>
    </article>
  );
}

/**
 * Awarding commits money (it drafts a purchase order), so it asks first, and
 * says where the order goes and whether it needs approval.
 */
function AwardDialog({
  awarding,
  settings,
  onClose,
}: {
  awarding: Awarding | null;
  settings: PurchasingSettings;
  onClose: () => void;
}) {
  const router = useRouter();
  const award = useAwardQuote();
  const [refusal, setRefusal] = useState<string | null>(null);
  // Keeps the last one on screen while the dialog closes.
  const [last, setLast] = useState(awarding);
  if (awarding && awarding.quote.id !== last?.quote.id) setLast(awarding);
  if (!last) return null;
  const { request, quote: shown } = last;

  const withVat = shown.total * (1 + settings.vatRate);
  const needsApproval = withVat > settings.approvalThreshold;

  const confirm = () => {
    setRefusal(null);
    award.mutate(
      { requestId: request.id, quoteId: shown.id },
      {
        onSuccess: (updated) => {
          onClose();
          const order = updated.award?.purchaseOrder;
          toast.success(`${request.code} awarded to ${shown.supplier.name}`, {
            description: order
              ? `${order.code} drafted${needsApproval ? `, waiting for ${settings.approver.name}'s approval` : " and sent"}`
              : undefined,
            action: order
              ? { label: "View", onClick: () => router.push("/inventory/orders") }
              : undefined,
          });
        },
        onError: (error) =>
          setRefusal(
            error instanceof ApiError
              ? error.message
              : "It wasn't awarded. Check your connection and try again.",
          ),
      },
    );
  };

  return (
    <Dialog
      open={awarding !== null}
      onOpenChange={(open) => {
        if (!open && !award.isPending) {
          setRefusal(null);
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Award {request.code} to {shown.supplier.name}?
          </DialogTitle>
          <DialogDescription>
            {describe(request)} at {formatMoney(shown.unitPrice)} / {request.unit}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-md text-ink-2">
            A purchase order for {formatMoney(withVat)} with VAT is drafted to {shown.supplier.name}
            , for delivery to {request.deliverTo?.name ?? "the site"} by{" "}
            {formatDate(request.neededBy)}.{" "}
            {needsApproval
              ? `It's over ${formatMoneyCompact(settings.approvalThreshold)}, so ${settings.approver.name} approves it before it goes out.`
              : "It goes straight to the supplier."}{" "}
            The other quotes are declined.
          </p>
          {refusal && (
            <Alert tone="danger" role="alert" title="It wasn't awarded">
              {refusal}
            </Alert>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={award.isPending}>Cancel</Button>
          </DialogClose>
          <Button variant="primary" loading={award.isPending} onClick={confirm}>
            Award &amp; draft PO
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The status column: when an open one closes, or which order an awarded one became. */
function RequestStatus({ request }: { request: QuoteRequest }) {
  if (request.status === "open") {
    const days = daysBetween(new Date(), request.closesOn);
    return (
      <Badge tone="info">
        {days <= 0 ? "Closes today" : `Closes ${formatDate(request.closesOn, "short")}`}
      </Badge>
    );
  }
  const order = request.award?.purchaseOrder;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge tone={QUOTE_REQUEST_STATUS[request.status].tone}>
        {QUOTE_REQUEST_STATUS[request.status].label}
      </Badge>
      {order && (
        <Link href="/inventory/orders" className="font-mono text-sm text-ink-2 hover:underline">
          {order.code}
        </Link>
      )}
    </span>
  );
}

function OtherRequests({
  requests,
  onRecord,
}: {
  requests: QuoteRequest[];
  onRecord: (request: QuoteRequest) => void;
}) {
  // Only an open request takes quotes from the table; a ready one has its own card.
  const record = (request: QuoteRequest) =>
    request.status === "open" && (
      <Button size="sm" onClick={() => onRecord(request)}>
        <Plus />
        Record quote
      </Button>
    );
  return (
    <Card aria-label="Other quote requests">
      <ul className="md:hidden">
        {requests.map((request) => (
          <li
            key={request.id}
            className="flex flex-col gap-1 border-b border-line px-4.5 py-3.5 last:border-b-0"
          >
            <span className="font-medium">{describe(request)}</span>
            <span className="text-sm text-ink-3">
              <span className="font-mono text-xs">{request.code}</span> ·{" "}
              {request.project?.name ?? "All sites"} · {request.quotes.length} of{" "}
              {request.invited.length} quotes
            </span>
            <span className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <RequestStatus request={request} />
              {record(request)}
            </span>
          </li>
        ))}
      </ul>
      <Table className="min-w-190 max-md:hidden">
        <TableHeader>
          <TableRow>
            <TableHead>Request</TableHead>
            <TableHead>Item</TableHead>
            <TableHead>For</TableHead>
            <TableHead>Quotes</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requests.map((request) => (
            <TableRow key={request.id}>
              <TableCell className="font-mono text-sm whitespace-nowrap text-ink-2">
                {request.code}
              </TableCell>
              <TableCell className="font-medium">{describe(request)}</TableCell>
              <TableCell className="text-ink-2">{request.project?.name ?? "All sites"}</TableCell>
              <TableCell className="tabular-nums">
                {request.quotes.length} of {request.invited.length}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-2">
                  <RequestStatus request={request} />
                  {record(request)}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

/**
 * A quote that came in by phone, email or letter, typed in by a buyer.
 * The suppliers asked come first; anyone not blocked can quote.
 */
function RecordQuoteDialog({
  request,
  settings,
  onClose,
}: {
  request: QuoteRequest | null;
  settings: PurchasingSettings;
  onClose: () => void;
}) {
  const record = useRecordQuote();
  // Keeps the last request on screen while the dialog closes.
  const [last, setLast] = useState(request);
  if (request && request.id !== last?.id) setLast(request);
  if (!last) return null;
  return (
    <Dialog
      open={request !== null}
      onOpenChange={(open) => !open && !record.isPending && onClose()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a quote for {last.code}</DialogTitle>
          <DialogDescription>{describe(last)}</DialogDescription>
        </DialogHeader>
        <QueryBoundary fallback={<div className="h-60" />}>
          <QuoteForm request={last} settings={settings} record={record} onDone={onClose} />
        </QueryBoundary>
      </DialogContent>
    </Dialog>
  );
}

function QuoteForm({
  request,
  settings,
  record,
  onDone,
}: {
  request: QuoteRequest;
  settings: PurchasingSettings;
  record: ReturnType<typeof useRecordQuote>;
  onDone: () => void;
}) {
  const { data: suppliers } = useSuppliers();
  const [draft, setDraft] = useState<QuoteDraft>({
    supplierId: "",
    unitPrice: "",
    leadTimeDays: "",
    paymentTerms: "",
  });
  const [errors, setErrors] = useState<QuoteErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const quoted = new Set(request.quotes.map((quote) => quote.supplier.id));
  const asked = new Set(request.invited.map((supplier) => supplier.id));
  const open = suppliers.filter(
    (supplier) => supplier.status !== "blocked" && !quoted.has(supplier.id),
  );

  const set = <K extends keyof QuoteDraft>(key: K, value: QuoteDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  // Picking a supplier fills in their usual terms.
  const choose = (supplierId: string) => {
    set("supplierId", supplierId);
    const terms = suppliers.find((supplier) => supplier.id === supplierId)?.paymentTerms;
    if (terms && settings.supplierPaymentTerms.includes(terms) && !draft.paymentTerms) {
      set("paymentTerms", terms);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateQuote(draft);
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    record.mutate(
      { requestId: request.id, input: toQuoteInput(draft) },
      {
        onSuccess: (updated) => {
          onDone();
          const supplier = suppliers.find((entry) => entry.id === draft.supplierId);
          toast.success(`${supplier?.name ?? "The"} quote recorded`, {
            description:
              updated.status === "ready"
                ? `Every quote for ${updated.code} is in: it's ready to compare.`
                : `${updated.quotes.length} of ${updated.invited.length} quotes in for ${updated.code}.`,
          });
        },
        onError: (error) =>
          setRefusal(error instanceof ApiError ? error.message : "It wasn't recorded. Try again."),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="Supplier" required error={errors.supplierId}>
          <Select value={draft.supplierId} onChange={(event) => choose(event.target.value)}>
            <option value="" disabled>
              Who quoted
            </option>
            {[true, false].map((wasAsked) => {
              const group = open.filter((supplier) => asked.has(supplier.id) === wasAsked);
              return (
                group.length > 0 && (
                  <optgroup key={String(wasAsked)} label={wasAsked ? "Asked" : "Not asked"}>
                    {group.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </option>
                    ))}
                  </optgroup>
                )
              );
            })}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Price per ${request.unit}`} required error={errors.unitPrice}>
            <MoneyInput
              value={draft.unitPrice}
              onValueChange={(value) => set("unitPrice", value)}
            />
          </Field>
          <Field label="Delivery" required error={errors.leadTimeDays}>
            <NumberInput
              value={draft.leadTimeDays}
              suffix="days"
              onValueChange={(value) => set("leadTimeDays", value)}
            />
          </Field>
        </div>
        <Field label="Payment terms" required error={errors.paymentTerms}>
          <Select
            value={draft.paymentTerms}
            onChange={(event) => set("paymentTerms", event.target.value)}
          >
            <option value="" disabled>
              As offered
            </option>
            {settings.supplierPaymentTerms.map((terms) => (
              <option key={terms} value={terms}>
                {terms}
              </option>
            ))}
          </Select>
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="It wasn't recorded">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={record.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={record.isPending}>
          Record quote
        </Button>
      </DialogFooter>
    </form>
  );
}
