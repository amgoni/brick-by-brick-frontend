"use client";

import { PackageCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { formatQuantity, unitDecimals } from "@/components/inventory/inventory-status";
import {
  DELIVERY_NOTE_LIMIT,
  outstanding,
  toDeliveryInput,
  validateDelivery,
  type DeliveryDraft,
  type DeliveryErrors,
} from "@/components/inventory/purchase-order-rules";
import { Alert } from "@/components/ui/alert";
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
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input, NumberInput } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { PurchaseOrder } from "@/lib/api/types";
import { toISODate } from "@/lib/format";
import { useReceiveDelivery } from "@/lib/queries/inventory";

/**
 * Receive against an order, from its row. The component stays mounted
 * whatever the order's status, because receiving the last of it makes it
 * "received" and its button goes; the dialog still has to close and say so.
 */
export function ReceiveDelivery({ order }: { order: PurchaseOrder }) {
  const receive = useReceiveDelivery();
  const [open, setOpen] = useState(false);
  // The page stays mounted when it's left; the dialog shouldn't be open on return.
  useLayoutEffect(() => () => setOpen(false), []);
  const receivable = order.status === "ordered" || order.status === "part_delivered";

  return (
    <>
      {receivable && (
        <Button size="sm" onClick={() => setOpen(true)}>
          <PackageCheck />
          Receive
        </Button>
      )}
      <Dialog open={open} onOpenChange={(next) => !receive.isPending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Receive against {order.code}</DialogTitle>
            <DialogDescription>
              From {order.supplier.name}, into {order.deliverTo.name}
            </DialogDescription>
          </DialogHeader>
          {/* Unmounted while closed, so every delivery starts afresh. */}
          <DeliveryForm order={order} receive={receive} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function DeliveryForm({
  order,
  receive,
  onDone,
}: {
  order: PurchaseOrder;
  receive: ReturnType<typeof useReceiveDelivery>;
  onDone: () => void;
}) {
  const router = useRouter();
  const today = toISODate(new Date());
  const raisedOn = toISODate(order.raisedAt);
  const lines = order.lines.filter((line) => outstanding(line) > 0);
  const [draft, setDraft] = useState<DeliveryDraft>(() => ({
    // Usually all that's left arrives, so that's what it starts with.
    quantities: Object.fromEntries(lines.map((line) => [line.item.id, String(outstanding(line))])),
    deliveryNote: "",
    receivedOn: today,
  }));
  const [errors, setErrors] = useState<DeliveryErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const clear = (key: string) =>
    setErrors((current) =>
      current[key] || current.lines ? { ...current, [key]: undefined, lines: undefined } : current,
    );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateDelivery(draft, { order, today });
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    receive.mutate(
      { id: order.id, input: toDeliveryInput(draft) },
      {
        onSuccess: (updated) => {
          onDone();
          toast.success(
            updated.status === "received"
              ? `${updated.code} received in full`
              : `Part of ${updated.code} received`,
            {
              description: `Into ${updated.deliverTo.name}. The stock there is up to date.`,
              action: { label: "View", onClick: () => router.push("/inventory/movements") },
            },
          );
        },
        onError: (error) =>
          setRefusal(
            error instanceof ApiError
              ? error.message
              : "Nothing was received. Check your connection and try again.",
          ),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        {lines.map((line) => (
          <Field
            key={line.item.id}
            label={`${line.item.name}, arrived`}
            error={errors[line.item.id]}
            hint={`${formatQuantity(line.received, line.item.unit)} of ${formatQuantity(line.quantity, line.item.unit)} in so far`}
          >
            <NumberInput
              value={draft.quantities[line.item.id] ?? ""}
              decimals={unitDecimals(line.item.unit)}
              suffix={line.item.unit.symbol}
              onValueChange={(value) => {
                setDraft((current) => ({
                  ...current,
                  quantities: { ...current.quantities, [line.item.id]: value },
                }));
                clear(line.item.id);
              }}
            />
          </Field>
        ))}
        {errors.lines && (
          <p role="alert" className="text-xs text-danger">
            {errors.lines}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date received" required error={errors.receivedOn}>
            <Input
              type="date"
              min={raisedOn}
              max={today}
              value={draft.receivedOn}
              onChange={(event) => {
                setDraft((current) => ({ ...current, receivedOn: event.target.value }));
                clear("receivedOn");
              }}
            />
          </Field>
          <Field label="Delivery note no." hint="The supplier's, from the paperwork">
            <Input
              value={draft.deliveryNote}
              maxLength={DELIVERY_NOTE_LIMIT}
              className="font-mono"
              onChange={(event) =>
                setDraft((current) => ({ ...current, deliveryNote: event.target.value }))
              }
            />
          </Field>
        </div>
        {refusal && (
          <Alert tone="danger" role="alert" title="Nothing was received">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={receive.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={receive.isPending}>
          Receive
        </Button>
      </DialogFooter>
    </form>
  );
}
