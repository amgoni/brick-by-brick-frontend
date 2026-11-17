"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Banknote, Check, MessageSquareWarning, ReceiptText } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { ConfirmDecisionDialog } from "@/components/approvals/decision";
import { QueryBoundary } from "@/components/data/query-boundary";
import { BILL_STATUS, describeCheck } from "@/components/suppliers/supplier-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Stat, StatStrip } from "@/components/ui/stat";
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
import type { SupplierBill } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatCount, formatDate, formatDateParts, formatMoney } from "@/lib/format";
import { inventoryQueries } from "@/lib/queries/inventory";
import { supplierQueries, useBillAction, useRunPayments } from "@/lib/queries/suppliers";
import { Alert } from "@/components/ui/alert";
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

/*
 * Supplier bills, checked before they're paid: each is matched by the server
 * to the order it's for and to what was actually delivered (the "three-way
 * match"), or to a hire agreement or a certified valuation. A bill that
 * matches can be approved into the next payment run; one that doesn't is on
 * hold until it's queried and corrected.
 */

/** The Bills to pay tab. */
export function SupplierBills() {
  return (
    <QueryBoundary fallback={<BillsSkeleton />}>
      <BillList />
    </QueryBoundary>
  );
}

function BillsSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-2 rounded-xl border border-line p-4.5 md:flex-row">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-6 w-36" />
          </div>
        ))}
      </div>
      <Card>
        <TableSkeleton rows={5} columns={6} />
      </Card>
    </>
  );
}

const sum = (bills: SupplierBill[]) => bills.reduce((total, bill) => total + bill.amount, 0);

/** Bill amounts carry VAT, so they can have kobo: show them when they do. */
const amount = (value: number) => formatMoney(value, { kobo: !Number.isInteger(value) });

function BillList() {
  const [{ data: bills }, { data: settings }] = useSuspenseQueries({
    queries: [supplierQueries.bills(), inventoryQueries.purchasingSettings()],
  });
  const ready = bills.filter((bill) => bill.status === "to_approve");
  const held = bills.filter((bill) => bill.status === "on_hold" || bill.status === "queried");
  const scheduled = bills.filter((bill) => bill.status === "scheduled");

  return (
    <>
      <StatStrip aria-label="Payables summary">
        <Stat
          label="Ready to pay"
          value={amount(sum(ready))}
          meta={`${formatCount(ready.length, "bill")} matched or certified`}
        />
        <Stat
          label="On hold"
          value={<span className={cn(held.length > 0 && "text-warning")}>{amount(sum(held))}</span>}
          meta={
            held.length === 0
              ? "Every bill matches"
              : held.length === 1
                ? "1 bill doesn't match what arrived"
                : `${formatCount(held.length, "bill")} don't match what arrived`
          }
        />
        <Stat
          label="Scheduled for payment"
          value={amount(sum(scheduled))}
          meta={`Next payment run ${formatDateParts(settings.nextPaymentRun).weekday} ${formatDate(settings.nextPaymentRun, "short")}`}
        />
      </StatStrip>

      {/* Always mounted: paying the bills empties it, and it still has to say so. */}
      <PaymentRunBar scheduled={scheduled} nextRun={settings.nextPaymentRun} />

      <Card>
        {bills.length === 0 ? (
          <EmptyState
            icon={<ReceiptText />}
            title="No supplier bills"
            description="Bills from suppliers show here, matched to their orders, until they're paid."
          />
        ) : (
          <>
            <ul className="md:hidden">
              {bills.map((bill) => {
                const check = describeCheck(bill.check);
                return (
                  <li
                    key={bill.id}
                    className="flex flex-col gap-1.5 border-b border-line px-4.5 py-3.5 last:border-b-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-medium">{bill.supplier.name}</span>
                      <span className="font-medium tabular-nums">{amount(bill.amount)}</span>
                    </div>
                    <p className="text-sm text-ink-3">
                      <span className="font-mono text-xs">{bill.number}</span> · against{" "}
                      <span className="font-mono text-xs">{bill.against.code}</span> · due{" "}
                      {formatDate(bill.dueOn, "short")}
                    </p>
                    <p className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
                      <Badge tone={check.tone}>{check.label}</Badge>
                      {check.note}
                    </p>
                    <div className="mt-1 flex justify-end">
                      <BillAction bill={bill} nextRun={settings.nextPaymentRun} />
                    </div>
                  </li>
                );
              })}
            </ul>

            <Table className="min-w-260 max-md:hidden">
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier &amp; bill</TableHead>
                  <TableHead>Against</TableHead>
                  <TableHead>Match</TableHead>
                  <TableHead numeric>Amount</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bills.map((bill) => {
                  const check = describeCheck(bill.check);
                  return (
                    <TableRow key={bill.id}>
                      <TableCell className="py-2.5">
                        <div className="font-medium">{bill.supplier.name}</div>
                        <div className="font-mono text-xs text-ink-3">{bill.number}</div>
                      </TableCell>
                      <TableCell className="font-mono text-sm whitespace-nowrap text-ink-2">
                        {bill.against.code}
                      </TableCell>
                      <TableCell>
                        <div className="flex min-w-0 items-center gap-2">
                          <Badge tone={check.tone}>{check.label}</Badge>
                          <span className="truncate text-sm text-ink-3">{check.note}</span>
                        </div>
                      </TableCell>
                      <TableCell numeric className="font-medium">
                        {amount(bill.amount)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-ink-2 tabular-nums">
                        {formatDate(bill.dueOn, "short")}
                      </TableCell>
                      <TableCell className="text-right">
                        <BillAction bill={bill} nextRun={settings.nextPaymentRun} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </>
        )}
      </Card>
    </>
  );
}

/**
 * What can be done with a bill now. Approving pays a supplier, so it asks
 * first; a query only emails the supplier, so it goes in one click.
 */
function BillAction({ bill, nextRun }: { bill: SupplierBill; nextRun: string }) {
  const action = useBillAction();
  const [confirming, setConfirming] = useState(false);
  // The page stays mounted when it's left; the dialog shouldn't be open on return.
  useLayoutEffect(() => () => setConfirming(false), []);

  const failed = (verb: string) => (error: unknown) =>
    toast.error(`${bill.number} wasn't ${verb}`, {
      description: error instanceof ApiError ? error.message : "Something went wrong. Try again.",
    });

  if (bill.status === "paid") {
    return (
      <Badge tone={BILL_STATUS.paid.tone}>
        Paid · {formatDate(bill.paidOn ?? nextRun, "short")}
      </Badge>
    );
  }
  if (bill.status === "scheduled") {
    return (
      <Badge tone={BILL_STATUS.scheduled.tone}>
        Scheduled · {formatDate(bill.scheduledFor ?? nextRun, "short")}
      </Badge>
    );
  }
  if (bill.status === "queried") {
    return <Badge tone={BILL_STATUS.queried.tone}>{BILL_STATUS.queried.label}</Badge>;
  }
  if (bill.status === "on_hold") {
    return (
      <Button
        size="sm"
        loading={action.isPending}
        onClick={() =>
          action.mutate(
            { id: bill.id, action: "query" },
            {
              onSuccess: () =>
                toast.success(`Query sent to ${bill.supplier.name}`, {
                  description: `With the delivery note attached. ${bill.number} stays on hold until a corrected bill arrives.`,
                }),
              onError: failed("queried"),
            },
          )
        }
      >
        {!action.isPending && <MessageSquareWarning />}
        Query supplier
      </Button>
    );
  }

  return (
    <>
      <Button size="sm" onClick={() => setConfirming(true)}>
        <Check />
        Approve for payment
      </Button>
      <ConfirmDecisionDialog
        open={confirming}
        onOpenChange={setConfirming}
        decision="approve"
        code={bill.number}
        description={`${bill.supplier.name} · against ${bill.against.code}`}
        consequence={`${amount(bill.amount)} goes to ${bill.supplier.name} in the payment run on ${formatDate(nextRun, "full")}.`}
        pending={action.isPending}
        onConfirm={() =>
          action.mutate(
            { id: bill.id, action: "approve" },
            {
              onSuccess: (updated) => {
                setConfirming(false);
                toast.success(`${updated.number} approved for payment`, {
                  description: `${amount(updated.amount)} in the run on ${formatDate(updated.scheduledFor ?? nextRun)}`,
                });
              },
              onError: (error) => {
                setConfirming(false);
                failed("approved")(error);
              },
            },
          )
        }
      />
    </>
  );
}

/**
 * The bills approved for payment, and the button that pays them: the weekly
 * run, done now. It commits money, so it asks first.
 */
function PaymentRunBar({ scheduled, nextRun }: { scheduled: SupplierBill[]; nextRun: string }) {
  const pay = useRunPayments();
  // The bills being paid stay on screen while the dialog closes, after the list has emptied.
  const [bills, setBills] = useState(scheduled);
  if (scheduled.length > 0 && scheduled !== bills) setBills(scheduled);
  const [confirming, setConfirming] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  // The page stays mounted when it's left; the dialog shouldn't be open on return.
  useLayoutEffect(() => () => setConfirming(false), []);
  const total = sum(bills);
  const suppliers = new Set(bills.map((bill) => bill.supplier.id)).size;

  const confirm = () => {
    setRefusal(null);
    pay.mutate(undefined, {
      onSuccess: (run) => {
        setConfirming(false);
        toast.success(`Payment run done: ${amount(run.total)} paid`, {
          description: `${formatCount(run.bills.length, "bill")}, ${formatDate(run.paidOn)}`,
        });
      },
      onError: (error) =>
        setRefusal(error instanceof ApiError ? error.message : "Nothing was paid. Try again."),
    });
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4.5 py-3",
        scheduled.length === 0 && "hidden",
      )}
    >
      <p className="text-md text-ink-2">
        <span className="font-medium text-ink">{formatCount(bills.length, "bill")}</span> approved
        for payment, <span className="font-medium text-ink tabular-nums">{amount(total)}</span>, in
        the run on {formatDate(nextRun, "full")}.
      </p>
      <Button size="sm" onClick={() => setConfirming(true)}>
        <Banknote />
        Run payments now
      </Button>
      <Dialog open={confirming} onOpenChange={(open) => !pay.isPending && setConfirming(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay {formatCount(bills.length, "bill")} now?</DialogTitle>
            <DialogDescription>
              {amount(total)} to {formatCount(suppliers, "supplier")}, instead of on{" "}
              {formatDate(nextRun, "short")}.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <ul className="flex flex-col gap-1.5 text-md">
              {bills.map((bill) => (
                <li key={bill.id} className="flex justify-between gap-3">
                  <span>
                    {bill.supplier.name}{" "}
                    <span className="font-mono text-xs text-ink-3">{bill.number}</span>
                  </span>
                  <span className="tabular-nums">{amount(bill.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="text-md text-ink-2">
              The money leaves today. This can&rsquo;t be undone.
            </p>
            {refusal && (
              <Alert tone="danger" role="alert" title="Nothing was paid">
                {refusal}
              </Alert>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={pay.isPending}>Cancel</Button>
            </DialogClose>
            <Button variant="primary" loading={pay.isPending} onClick={confirm}>
              Pay {amount(total)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
