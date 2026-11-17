"use client";

import { useIsMutating, useSuspenseQueries } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { unitDecimals } from "@/components/inventory/inventory-status";
import {
  MAX_INVITED,
  toQuoteRequestInput,
  validateQuoteRequest,
  type QuoteRequestDraft,
  type QuoteRequestErrors,
} from "@/components/suppliers/supplier-rules";
import { SUPPLIER_STATUS } from "@/components/suppliers/supplier-status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input, NumberInput } from "@/components/ui/input";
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
import { formatCount, formatDate, toISODate } from "@/lib/format";
import { inventoryQueries } from "@/lib/queries/inventory";
import {
  CREATE_QUOTE_REQUEST,
  supplierQueries,
  useCreateQuoteRequest,
} from "@/lib/queries/suppliers";

interface RequestQuotesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Ask suppliers to price a catalogue item, delivered to a store by a date.
 * Their quotes are recorded against the request as they come in, then
 * compared and one awarded.
 */
export function RequestQuotesSheet({ open, onOpenChange }: RequestQuotesSheetProps) {
  const sending = useIsMutating({ mutationKey: CREATE_QUOTE_REQUEST }) > 0;
  return (
    <Sheet open={open} onOpenChange={(next) => (sending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Request quotes</SheetTitle>
          <SheetDescription>It gets its number when it&rsquo;s sent.</SheetDescription>
        </SheetHeader>
        <QueryBoundary fallback={<FormSkeleton />}>
          <RequestForm onDone={() => onOpenChange(false)} />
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

function RequestForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [{ data: items }, { data: locations }, { data: suppliers }] = useSuspenseQueries({
    queries: [inventoryQueries.items(), inventoryQueries.locations(), supplierQueries.list()],
  });
  const create = useCreateQuoteRequest();
  const today = toISODate(new Date());
  const [draft, setDraft] = useState<QuoteRequestDraft>({
    itemId: "",
    quantity: "",
    deliverToId: "",
    neededBy: "",
    closesOn: "",
    supplierIds: [],
  });
  const [errors, setErrors] = useState<QuoteRequestErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const item = items.find((entry) => entry.id === draft.itemId);
  const askable = suppliers.filter((supplier) => supplier.status !== "blocked");
  const categories = [...new Set(askable.map((supplier) => supplier.category))];

  const set = <K extends keyof QuoteRequestDraft>(key: K, value: QuoteRequestDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const toggle = (id: string, ticked: boolean) =>
    set(
      "supplierIds",
      ticked ? [...draft.supplierIds, id] : draft.supplierIds.filter((entry) => entry !== id),
    );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateQuoteRequest(draft, { today });
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    create.mutate(toQuoteRequestInput(draft), {
      onSuccess: (request) => {
        onDone();
        toast.success(
          `${request.code} sent to ${formatCount(request.invited.length, "supplier")}`,
          {
            description: `Quotes close ${formatDate(request.closesOn, "short")}`,
          },
        );
        router.push("/suppliers/quotes");
      },
      onError: (error) =>
        setRefusal(
          error instanceof ApiError
            ? error.message
            : "It wasn't sent. Check your connection and try again.",
        ),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <div className="grid gap-4 sm:grid-cols-[3fr_2fr]">
          <Field label="Item" required error={errors.itemId}>
            <Select value={draft.itemId} onChange={(event) => set("itemId", event.target.value)}>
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
          <Field label="Quantity" required error={errors.quantity}>
            <NumberInput
              value={draft.quantity}
              decimals={item ? unitDecimals(item.unit) : 2}
              suffix={item?.unit}
              onValueChange={(value) => set("quantity", value)}
            />
          </Field>
        </div>
        <Field label="Deliver to" required error={errors.deliverToId}>
          <Select
            value={draft.deliverToId}
            onChange={(event) => set("deliverToId", event.target.value)}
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quotes close" required error={errors.closesOn}>
            <Input
              type="date"
              min={today}
              max={draft.neededBy || undefined}
              value={draft.closesOn}
              onChange={(event) => set("closesOn", event.target.value)}
            />
          </Field>
          <Field label="Needed by" required error={errors.neededBy}>
            <Input
              type="date"
              min={draft.closesOn || today}
              value={draft.neededBy}
              onChange={(event) => set("neededBy", event.target.value)}
            />
          </Field>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-md font-medium">
            Suppliers to ask
            <span aria-hidden="true" className="text-danger">
              {" "}
              *
            </span>
            <span className="sr-only"> (required)</span>
          </legend>
          <p className="text-xs text-ink-3">
            Up to {MAX_INVITED}. Blocked suppliers can&rsquo;t be asked.
          </p>
          {categories.map((category) => (
            <div key={category} className="flex flex-col gap-1">
              <div className="mt-1 text-xs font-medium text-ink-3">{category}</div>
              {askable
                .filter((supplier) => supplier.category === category)
                .map((supplier, index) => (
                  <label key={supplier.id} className="flex items-center gap-2.5 py-1 text-md">
                    <Checkbox
                      checked={draft.supplierIds.includes(supplier.id)}
                      onCheckedChange={(checked) => toggle(supplier.id, checked === true)}
                      aria-invalid={errors.supplierIds && index === 0 ? true : undefined}
                    />
                    {supplier.name}
                    {supplier.status !== "approved" && (
                      <span className="text-sm text-ink-3">
                        · {SUPPLIER_STATUS[supplier.status].label.toLowerCase()}
                      </span>
                    )}
                  </label>
                ))}
            </div>
          ))}
          {errors.supplierIds && (
            <p role="alert" className="text-xs text-danger">
              {errors.supplierIds}
            </p>
          )}
        </fieldset>

        {refusal && (
          <Alert tone="danger" role="alert" title="It wasn't sent">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={create.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Send request
        </Button>
      </SheetFooter>
    </form>
  );
}
