"use client";

import { useIsMutating, useSuspenseQueries } from "@tanstack/react-query";
import { ShoppingCart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { formatQuantity, unitDecimals } from "@/components/inventory/inventory-status";
import {
  toTransferInput,
  validateTransfer,
  type TransferDraft,
  type TransferErrors,
} from "@/components/inventory/transfer-rules";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/input";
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
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { StockLevel } from "@/lib/api/types";
import { inventoryQueries, TRANSFER_STOCK, useTransferStock } from "@/lib/queries/inventory";
import { useUiStore, type TransferPrefill } from "@/store/ui.store";

/**
 * The transfer drawer: stock from one of the company's stores to another.
 * Mounted in the app shell like the purchase order drawer; Inventory's
 * Transfer stock opens it empty, an approved material request's Send opens
 * it filled in.
 */
export function TransferSheet() {
  const open = useUiStore((state) => state.transferOpen);
  const setOpen = useUiStore((state) => state.setTransferOpen);
  // Closing mid-submit would hide the answer, so the drawer waits for it.
  const sending = useIsMutating({ mutationKey: TRANSFER_STOCK }) > 0;

  return (
    <Sheet open={open} onOpenChange={(next) => (sending ? undefined : setOpen(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Transfer stock</SheetTitle>
          <SheetDescription>
            From one store to another. It gets its number when it&rsquo;s sent.
          </SheetDescription>
        </SheetHeader>
        <QueryBoundary fallback={<FormSkeleton />}>
          <TransferForm onDone={() => setOpen(false)} />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function FormSkeleton() {
  return (
    <SheetBody>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-control" />
        </div>
      ))}
    </SheetBody>
  );
}

const held = (stock: StockLevel[], itemId: string, locationId: string) =>
  stock.find((level) => level.item.id === itemId && level.location.id === locationId)?.quantity ??
  0;

/**
 * The draft a prefill starts: given an item and a destination but no source,
 * the store (other than the destination) holding the most of it.
 */
function initialDraft(prefill: TransferPrefill, stock: StockLevel[]): TransferDraft {
  const itemId = prefill.itemId ?? "";
  const source =
    prefill.fromId ??
    stock
      .filter((level) => level.item.id === itemId && level.location.id !== prefill.toId)
      .filter((level) => level.quantity > 0)
      .sort((a, b) => b.quantity - a.quantity)[0]?.location.id;
  return {
    itemId,
    fromId: source ?? "",
    toId: prefill.toId ?? "",
    quantity: prefill.quantity ? String(prefill.quantity) : "",
  };
}

function TransferForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const prefill = useUiStore((state) => state.transferPrefill);
  const openPurchaseOrder = useUiStore((state) => state.openPurchaseOrder);
  const [{ data: items }, { data: locations }, { data: stock }, { data: requests }] =
    useSuspenseQueries({
      queries: [
        inventoryQueries.items(),
        inventoryQueries.locations(),
        inventoryQueries.stock(),
        inventoryQueries.materialRequests(),
      ],
    });
  const transfer = useTransferStock();
  const [draft, setDraft] = useState(() => initialDraft(prefill, stock));
  const [errors, setErrors] = useState<TransferErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const request = requests.find((entry) => entry.id === prefill.materialRequestId);
  const item = items.find((entry) => entry.id === draft.itemId);
  const available = held(stock, draft.itemId, draft.fromId);
  const from = locations.find((entry) => entry.id === draft.fromId);
  const sources = locations.filter(
    (location) => location.id !== draft.toId && held(stock, draft.itemId, location.id) > 0,
  );

  const update = <K extends keyof TransferDraft>(key: K, value: TransferDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const orderInstead = () => {
    onDone();
    openPurchaseOrder({
      itemId: draft.itemId,
      deliverToId: draft.toId || undefined,
      quantity: request?.quantity,
    });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateTransfer(draft, { available, unit: item?.unit.symbol });
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    transfer.mutate(toTransferInput(draft, request?.id), {
      onSuccess: (movement) => {
        onDone();
        toast.success(
          `${movement.code}: ${formatQuantity(movement.quantity, movement.item.unit)} to ${movement.to}`,
          {
            description: `${movement.item.name} from ${movement.from}${request ? ` · ${request.code} sent` : ""}`,
            action: { label: "View", onClick: () => router.push("/inventory/movements") },
          },
        );
      },
      onError: (error) =>
        setRefusal(
          error instanceof ApiError
            ? error.message
            : "Nothing was moved. Check your connection and try again.",
        ),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        {request && (
          <Alert tone="info" title={`Sends ${request.code}`}>
            {formatQuantity(request.quantity, request.item.unit)} of {request.item.name} for{" "}
            {request.project.name}, asked for by {request.requestedBy.name}.
          </Alert>
        )}

        <Field label="Item" required error={errors.itemId}>
          <Select
            value={draft.itemId}
            disabled={Boolean(request)}
            onChange={(event) => {
              update("itemId", event.target.value);
              update("fromId", "");
            }}
          >
            <option value="" disabled>
              Choose an item
            </option>
            {items.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="From"
          required
          error={errors.fromId}
          hint={item && from ? `${formatQuantity(available, item.unit)} there now` : undefined}
        >
          <Select value={draft.fromId} onChange={(event) => update("fromId", event.target.value)}>
            <option value="" disabled>
              {item && sources.length === 0 ? "No other store has any" : "Choose a store"}
            </option>
            {locations
              .filter((location) => location.id !== draft.toId)
              .map((location) => {
                const quantity = held(stock, draft.itemId, location.id);
                return (
                  <option
                    key={location.id}
                    value={location.id}
                    disabled={Boolean(item) && quantity <= 0}
                  >
                    {location.name}
                    {item && ` · ${formatQuantity(quantity, item.unit)}`}
                  </option>
                );
              })}
          </Select>
        </Field>

        <Field label="To" required error={errors.toId}>
          <Select
            value={draft.toId}
            disabled={Boolean(request)}
            onChange={(event) => update("toId", event.target.value)}
          >
            <option value="" disabled>
              Choose a store
            </option>
            {locations
              .filter((location) => location.id !== draft.fromId)
              .map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
          </Select>
        </Field>

        <Field label="Quantity" required error={errors.quantity}>
          <NumberInput
            value={draft.quantity}
            onValueChange={(value) => update("quantity", value)}
            decimals={item ? unitDecimals(item.unit) : 2}
            suffix={item?.unit.symbol}
          />
        </Field>

        {item && sources.length === 0 && (
          <Alert tone="warning" title={`No other store has ${item.name}`}>
            <p>
              Order it from a supplier instead, for delivery straight to where it&rsquo;s needed.
            </p>
            <div className="mt-2">
              <Button size="sm" onClick={orderInstead}>
                <ShoppingCart />
                Raise a purchase order
              </Button>
            </div>
          </Alert>
        )}

        {refusal && (
          <Alert tone="danger" role="alert" title="Nothing was moved">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={transfer.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={transfer.isPending}>
          Send stock
        </Button>
      </SheetFooter>
    </form>
  );
}
