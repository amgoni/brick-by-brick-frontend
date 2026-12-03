"use client";

import { useIsMutating, useSuspenseQueries } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { formatQuantity, unitDecimals } from "@/components/inventory/inventory-status";
import {
  hasDraftErrors,
  LINE_LIMIT,
  newOrderLine,
  NOTES_LIMIT,
  previewTotals,
  toPurchaseOrderInput,
  validatePurchaseOrder,
  type DraftErrors,
  type OrderLineDraft,
  type PurchaseOrderDraft,
} from "@/components/inventory/purchase-order-rules";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input, MoneyInput, NumberInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { StockItem, Supplier } from "@/lib/api/types";
import { formatMoney, formatMoneyCompact, formatPercent, toISODate } from "@/lib/format";
import {
  CREATE_PURCHASE_ORDER,
  inventoryQueries,
  useCreatePurchaseOrder,
} from "@/lib/queries/inventory";
import { supplierQueries } from "@/lib/queries/suppliers";
import { useUiStore, type PurchaseOrderPrefill } from "@/store/ui.store";

/**
 * The new purchase order drawer. It lives in the app shell, so it opens over
 * whatever page asked for it: Inventory's button or a stock row's Order, the
 * dashboard's Reorder, or "New purchase order" in the palette.
 */
export function PurchaseOrderSheet() {
  const open = useUiStore((state) => state.purchaseOrderOpen);
  const setOpen = useUiStore((state) => state.setPurchaseOrderOpen);
  // Closing mid-submit would hide the answer, so the drawer waits for it.
  const sending = useIsMutating({ mutationKey: CREATE_PURCHASE_ORDER }) > 0;

  return (
    <Sheet open={open} onOpenChange={(next) => (sending ? undefined : setOpen(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>New purchase order</SheetTitle>
          <SheetDescription>It gets its number when you submit it.</SheetDescription>
        </SheetHeader>
        {/* Mounted only while open, so every order starts from a fresh draft. */}
        <QueryBoundary fallback={<FormSkeleton />}>
          <PurchaseOrderForm onDone={() => setOpen(false)} />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function FormSkeleton() {
  return (
    <SheetBody>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-control" />
        </div>
      ))}
    </SheetBody>
  );
}

/** Option groups for a select, one per category, in the order they first appear. */
function byCategory<T extends { category: string }>(entries: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const entry of entries) {
    groups.set(entry.category, [...(groups.get(entry.category) ?? []), entry]);
  }
  return [...groups];
}

function initialDraft(
  prefill: PurchaseOrderPrefill,
  items: StockItem[],
  suppliers: Supplier[],
): PurchaseOrderDraft {
  const item = items.find((entry) => entry.id === prefill.itemId);
  // A blocked supplier can't take orders, so it isn't filled in even when asked for.
  const supplier = suppliers.find(
    (entry) => entry.id === prefill.supplierId && entry.status !== "blocked",
  );
  return {
    supplierId: supplier?.id ?? "",
    deliverToId: prefill.deliverToId ?? "",
    lines: [
      newOrderLine({
        itemId: item?.id ?? "",
        quantity: prefill.quantity ? String(prefill.quantity) : "",
        unitPrice: item ? String(item.unitCost) : "",
      }),
    ],
    expectedDelivery: "",
    notes: "",
  };
}

function PurchaseOrderForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const prefill = useUiStore((state) => state.purchaseOrderPrefill);
  const [
    { data: suppliers },
    { data: locations },
    { data: items },
    { data: stock },
    { data: settings },
  ] = useSuspenseQueries({
    queries: [
      supplierQueries.list(),
      inventoryQueries.locations(),
      inventoryQueries.items(),
      inventoryQueries.stock(),
      inventoryQueries.purchasingSettings(),
    ],
  });
  const create = useCreatePurchaseOrder();

  const [draft, setDraft] = useState(() => initialDraft(prefill, items, suppliers));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const today = toISODate(new Date());

  const store = locations.find((entry) => entry.id === draft.deliverToId);
  const totals = previewTotals(draft, settings.vatRate);
  const needsApproval = totals !== null && totals.total > settings.approvalThreshold;

  const update = <K extends Exclude<keyof PurchaseOrderDraft, "lines">>(
    key: K,
    value: PurchaseOrderDraft[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
    // A field's message goes as soon as it's being fixed.
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const updateLine = (key: string, changes: Partial<Omit<OrderLineDraft, "key">>) => {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.key === key ? { ...line, ...changes } : line)),
    }));
    setErrors((current) => {
      const lineErrors = current.lines?.[key];
      if (!lineErrors) return current;
      const cleared = Object.fromEntries(
        Object.entries(lineErrors).filter(([field]) => !(field in changes)),
      );
      return { ...current, lines: { ...current.lines, [key]: cleared } };
    });
  };

  // Picking an item fills in the last price paid for it, unless a price of
  // someone's own is already there.
  const chooseItem = (line: OrderLineDraft, itemId: string) => {
    const next = items.find((entry) => entry.id === itemId);
    const previous = items.find((entry) => entry.id === line.itemId);
    const priceIsDefault = line.unitPrice === "" || line.unitPrice === String(previous?.unitCost);
    updateLine(line.key, {
      itemId,
      ...(next && priceIsDefault && { unitPrice: String(next.unitCost) }),
    });
  };

  const addLine = () => {
    const line = newOrderLine();
    setDraft((current) => ({ ...current, lines: [...current.lines, line] }));
    // The click's render lands before the next frame; then the new line's item takes the cursor.
    requestAnimationFrame(() => document.getElementById(`${line.key}-item`)?.focus());
  };

  const removeLine = (key: string) =>
    setDraft((current) => ({
      ...current,
      lines: current.lines.filter((line) => line.key !== key),
    }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validatePurchaseOrder(draft, { today, items, suppliers });
    if (hasDraftErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    create.mutate(toPurchaseOrderInput(draft), {
      onSuccess: (order) => {
        onDone();
        toast.success(
          order.status === "awaiting_approval"
            ? `${order.code} sent to ${settings.approver.name} for approval`
            : `${order.code} placed with ${order.supplier.name}`,
          {
            description: `${formatMoney(order.total)} · delivery to ${order.deliverTo.name}`,
            action: { label: "View", onClick: () => router.push("/inventory/orders") },
          },
        );
      },
      onError: (error) =>
        setRefusal(
          error instanceof ApiError
            ? error.message
            : "The order couldn't be sent. Check your connection and try again.",
        ),
    });
  };

  const money = (amount: number) => formatMoney(amount, { kobo: !Number.isInteger(amount) });

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="Supplier" required error={errors.supplierId}>
          <Select
            value={draft.supplierId}
            onChange={(event) => update("supplierId", event.target.value)}
          >
            <option value="" disabled>
              Choose a supplier
            </option>
            {byCategory(suppliers).map(([category, entries]) => (
              <optgroup key={category} label={category}>
                {entries.map((supplier) => (
                  <option
                    key={supplier.id}
                    value={supplier.id}
                    disabled={supplier.status === "blocked"}
                  >
                    {supplier.name}
                    {supplier.status === "blocked" && " (blocked)"}
                    {supplier.status === "under_review" && " (under review)"}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>

        <Field label="Deliver to" required error={errors.deliverToId}>
          <Select
            value={draft.deliverToId}
            onChange={(event) => update("deliverToId", event.target.value)}
          >
            <option value="" disabled>
              Choose a store
            </option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </Select>
        </Field>

        <ol className="flex flex-col gap-3">
          {draft.lines.map((line, index) => {
            const item = items.find((entry) => entry.id === line.itemId);
            const level = stock.find(
              (entry) => entry.item.id === line.itemId && entry.location.id === draft.deliverToId,
            );
            const lineErrors = draft.lines.length > 0 ? (errors.lines?.[line.key] ?? {}) : {};
            const labelId = `${line.key}-label`;
            return (
              <li
                key={line.key}
                role="group"
                aria-labelledby={labelId}
                className="flex flex-col gap-3 rounded-lg border border-line p-3.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <span id={labelId} className="text-sm font-medium text-ink-3">
                    Item {index + 1}
                  </span>
                  {draft.lines.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeLine(line.key)}
                      aria-label={`Remove item ${index + 1}`}
                    >
                      <Trash2 />
                      Remove
                    </Button>
                  )}
                </div>
                <Field label="Item" required htmlFor={`${line.key}-item`} error={lineErrors.itemId}>
                  <Select
                    value={line.itemId}
                    onChange={(event) => chooseItem(line, event.target.value)}
                  >
                    <option value="" disabled>
                      Choose an item
                    </option>
                    {byCategory(items).map(([category, entries]) => (
                      <optgroup key={category} label={category}>
                        {entries.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Quantity"
                    required
                    error={lineErrors.quantity}
                    hint={
                      item && store
                        ? level
                          ? `${formatQuantity(level.quantity, item.unit)} there now; reorder at ${formatQuantity(level.reorderLevel, item.unit)}`
                          : `None at ${store.name} yet`
                        : undefined
                    }
                  >
                    <NumberInput
                      value={line.quantity}
                      onValueChange={(value) => updateLine(line.key, { quantity: value })}
                      decimals={item ? unitDecimals(item.unit) : 2}
                      suffix={item?.unit.symbol}
                    />
                  </Field>
                  <Field
                    label="Unit price"
                    required
                    error={lineErrors.unitPrice}
                    hint={item ? `Last paid ${formatMoney(item.unitCost)}` : undefined}
                  >
                    <MoneyInput
                      value={line.unitPrice}
                      onValueChange={(value) => updateLine(line.key, { unitPrice: value })}
                    />
                  </Field>
                </div>
              </li>
            );
          })}
        </ol>
        {draft.lines.length < LINE_LIMIT && (
          <div>
            <Button size="sm" onClick={addLine}>
              <Plus />
              Add another item
            </Button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Expected delivery" error={errors.expectedDelivery}>
            <Input
              type="date"
              min={today}
              value={draft.expectedDelivery}
              onChange={(event) => update("expectedDelivery", event.target.value)}
            />
          </Field>
        </div>

        <Field
          label="Notes for the supplier"
          error={errors.notes}
          hint={`${draft.notes.length} of ${NOTES_LIMIT} characters`}
        >
          <Textarea
            value={draft.notes}
            maxLength={NOTES_LIMIT}
            onChange={(event) => update("notes", event.target.value)}
            placeholder="Delivery window, gate contact, offloading…"
          />
        </Field>

        <dl className="flex flex-col gap-2 rounded-lg border border-line px-4 py-3.5 text-md tabular-nums">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-3">Subtotal</dt>
            <dd>{totals ? money(totals.subtotal) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-3">VAT {formatPercent(settings.vatRate, { decimals: 1 })}</dt>
            <dd>{totals ? money(totals.vat) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-line pt-2 font-semibold">
            <dt>Total</dt>
            <dd>{totals ? money(totals.total) : "—"}</dd>
          </div>
        </dl>

        <Alert tone={needsApproval ? "warning" : "info"}>
          {needsApproval
            ? `Over ${formatMoneyCompact(settings.approvalThreshold)}, so ${settings.approver.name} approves it before it goes to the supplier.`
            : `Up to ${formatMoneyCompact(settings.approvalThreshold)}, an order goes straight to the supplier. Over that, ${settings.approver.name} approves it first.`}
        </Alert>

        {refusal && (
          <Alert tone="danger" role="alert" title="The order wasn't sent">
            {refusal}
          </Alert>
        )}
      </SheetBody>

      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={create.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          {needsApproval ? "Submit for approval" : "Place order"}
        </Button>
      </SheetFooter>
    </form>
  );
}
