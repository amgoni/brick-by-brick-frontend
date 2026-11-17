"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Ban, CircleCheck, ScrollText, Undo2 } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { describeOrderLines, ORDER_STATUS } from "@/components/inventory/inventory-status";
import { BILL_STATUS } from "@/components/suppliers/supplier-status";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Field } from "@/components/ui/field";
import {
  List,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemTitle,
} from "@/components/ui/list";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Stat, StatStrip } from "@/components/ui/stat";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { SupplierDetail } from "@/lib/api/types";
import { formatCount, formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { inventoryQueries } from "@/lib/queries/inventory";
import { supplierQueries, useSupplierDecision } from "@/lib/queries/suppliers";

const REASON_LIMIT = 200;

/**
 * What can be decided about a supplier now: approve one under review (the
 * server checks its documents), block an approved one (with a reason), or
 * unblock a blocked one, which puts it back under review.
 */
export function SupplierDecision({ supplier }: { supplier: SupplierDetail }) {
  const decide = useSupplierDecision();
  const [blocking, setBlocking] = useState(false);
  const [reason, setReason] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  // The page stays mounted when it's left; the dialog shouldn't be open on return.
  useLayoutEffect(() => () => setBlocking(false), []);

  const failed = (error: unknown) =>
    toast.error(`${supplier.name} wasn't changed`, {
      description: error instanceof ApiError ? error.message : "Something went wrong. Try again.",
    });

  const approve = () =>
    decide.mutate(
      { id: supplier.id, action: "approve" },
      { onSuccess: (updated) => toast.success(`${updated.name} approved`), onError: failed },
    );

  const unblock = () =>
    decide.mutate(
      { id: supplier.id, action: "unblock" },
      {
        onSuccess: (updated) =>
          toast.success(`${updated.name} unblocked`, { description: "It's back under review." }),
        onError: failed,
      },
    );

  const block = () => {
    if (!reason.trim()) {
      setRefusal("Say why it's blocked: buyers see it.");
      return;
    }
    setRefusal(null);
    decide.mutate(
      { id: supplier.id, action: "block", reason: reason.trim() },
      {
        onSuccess: (updated) => {
          setBlocking(false);
          setReason("");
          toast.success(`${updated.name} blocked`, { description: "It can't be sent new orders." });
        },
        onError: (error) =>
          setRefusal(error instanceof ApiError ? error.message : "It wasn't blocked. Try again."),
      },
    );
  };

  return (
    <>
      {supplier.status === "under_review" && (
        <Button size="sm" loading={decide.isPending} onClick={approve}>
          {!decide.isPending && <CircleCheck />}
          Approve
        </Button>
      )}
      {supplier.status === "blocked" && (
        <Button size="sm" loading={decide.isPending} onClick={unblock}>
          {!decide.isPending && <Undo2 />}
          Unblock
        </Button>
      )}
      {supplier.status === "approved" && (
        <Button size="sm" variant="ghost" onClick={() => setBlocking(true)}>
          <Ban />
          Block
        </Button>
      )}
      <Dialog open={blocking} onOpenChange={(open) => !decide.isPending && setBlocking(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Block {supplier.name}?</DialogTitle>
            <DialogDescription>
              It won&rsquo;t be sent new orders or asked for quotes.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field
              label="Why"
              required
              error={refusal ?? undefined}
              hint={`Shown to buyers. ${reason.length} of ${REASON_LIMIT} characters`}
            >
              <Textarea
                value={reason}
                maxLength={REASON_LIMIT}
                placeholder="Tax clearance expired; deliveries short three times"
                onChange={(event) => {
                  setReason(event.target.value);
                  setRefusal(null);
                }}
              />
            </Field>
            <Alert tone="info">
              Orders already placed carry on. Unblocking puts it back under review.
            </Alert>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={decide.isPending}>Cancel</Button>
            </DialogClose>
            <Button variant="danger" loading={decide.isPending} onClick={block}>
              Block supplier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The supplier's statement: what's on order with them, and their bills. */
export function SupplierStatement({ supplier }: { supplier: SupplierDetail }) {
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
            <SheetTitle>{supplier.name}</SheetTitle>
            <SheetDescription>Statement: orders and bills</SheetDescription>
          </SheetHeader>
          <SheetBody className="gap-5">
            <QueryBoundary fallback={<ListSkeleton rows={4} />}>
              <Statement supplier={supplier} />
            </QueryBoundary>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}

function Statement({ supplier }: { supplier: SupplierDetail }) {
  const [{ data: orders }, { data: bills }] = useSuspenseQueries({
    queries: [inventoryQueries.purchaseOrders(), supplierQueries.bills()],
  });
  const theirOrders = orders.filter((order) => order.supplier.id === supplier.id);
  const theirBills = bills.filter((bill) => bill.supplier.id === supplier.id);
  const owed = theirBills
    .filter((bill) => bill.status !== "paid")
    .reduce((total, bill) => total + bill.amount, 0);
  const open = theirOrders.filter(
    (order) =>
      order.status === "ordered" ||
      order.status === "part_delivered" ||
      order.status === "awaiting_approval",
  );
  const year = new Date().getFullYear();

  return (
    <>
      <StatStrip>
        <Stat label={`Billed in ${year}`} value={formatMoneyCompact(supplier.spendThisYear)} />
        <Stat
          label="Owed now"
          value={formatMoneyCompact(owed)}
          meta={formatCount(theirBills.filter((bill) => bill.status !== "paid").length, "bill")}
        />
        <Stat label="Open orders" value={open.length} />
      </StatStrip>

      <section aria-labelledby="statement-bills" className="flex flex-col gap-2">
        <h3 id="statement-bills" className="text-md font-semibold">
          Bills
        </h3>
        {theirBills.length === 0 ? (
          <p className="text-md text-ink-3">No bills from them.</p>
        ) : (
          <List className="rounded-lg border border-line">
            {theirBills.map((bill) => (
              <ListItem key={bill.id} className="items-start">
                <ListItemContent>
                  <ListItemTitle className="font-mono text-sm">{bill.number}</ListItemTitle>
                  <ListItemDescription>
                    Against {bill.against.code} ·{" "}
                    {bill.paidOn
                      ? `paid ${formatDate(bill.paidOn, "short")}`
                      : `due ${formatDate(bill.dueOn, "short")}`}
                  </ListItemDescription>
                </ListItemContent>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-medium tabular-nums">{formatMoney(bill.amount)}</span>
                  <Badge tone={BILL_STATUS[bill.status].tone}>
                    {BILL_STATUS[bill.status].label}
                  </Badge>
                </div>
              </ListItem>
            ))}
          </List>
        )}
      </section>

      <section aria-labelledby="statement-orders" className="flex flex-col gap-2">
        <h3 id="statement-orders" className="text-md font-semibold">
          Orders
        </h3>
        {theirOrders.length === 0 ? (
          <p className="text-md text-ink-3">No orders placed with them here yet.</p>
        ) : (
          <List className="rounded-lg border border-line">
            {theirOrders.map((order) => (
              <ListItem key={order.id} className="items-start">
                <ListItemContent>
                  <ListItemTitle className="font-mono text-sm">{order.code}</ListItemTitle>
                  <ListItemDescription>{describeOrderLines(order)}</ListItemDescription>
                </ListItemContent>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-medium tabular-nums">{formatMoney(order.total)}</span>
                  <Badge tone={ORDER_STATUS[order.status].tone}>
                    {ORDER_STATUS[order.status].label}
                  </Badge>
                </div>
              </ListItem>
            ))}
          </List>
        )}
      </section>
    </>
  );
}
