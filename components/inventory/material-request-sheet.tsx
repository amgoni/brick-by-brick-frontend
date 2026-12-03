"use client";

import { useIsMutating, useSuspenseQueries } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { formatQuantity, unitDecimals } from "@/components/inventory/inventory-status";
import {
  NOTE_LIMIT,
  toMaterialRequestInput,
  validateMaterialRequest,
  type MaterialRequestDraft,
  type MaterialRequestErrors,
} from "@/components/inventory/material-request-rules";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { toISODate } from "@/lib/format";
import {
  inventoryQueries,
  REQUEST_MATERIALS,
  useCreateMaterialRequest,
} from "@/lib/queries/inventory";
import { projectQueries } from "@/lib/queries/projects";
import { useUiStore } from "@/store/ui.store";

/**
 * Asking for materials for a site: what, how much, by when. It waits for
 * the project manager's approval, then the store sends it or it's ordered.
 * Mounted in the app shell; a project's Request materials, the dashboard's
 * quick actions and Inventory's requests all open it.
 */
export function MaterialRequestSheet() {
  const open = useUiStore((state) => state.materialRequestOpen);
  const setOpen = useUiStore((state) => state.setMaterialRequestOpen);
  // Closing mid-submit would hide the answer, so the drawer waits for it.
  const sending = useIsMutating({ mutationKey: REQUEST_MATERIALS }) > 0;

  return (
    <Sheet open={open} onOpenChange={(next) => (sending ? undefined : setOpen(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Request materials</SheetTitle>
          <SheetDescription>
            For a site. It waits for the project manager to approve it.
          </SheetDescription>
        </SheetHeader>
        <QueryBoundary fallback={<FormSkeleton />}>
          <RequestForm onDone={() => setOpen(false)} />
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
  const prefill = useUiStore((state) => state.materialRequestPrefill);
  const [{ data: projects }, { data: items }, { data: locations }, { data: stock }] =
    useSuspenseQueries({
      queries: [
        projectQueries.list(),
        inventoryQueries.items(),
        inventoryQueries.locations(),
        inventoryQueries.stock(),
      ],
    });
  const create = useCreateMaterialRequest();
  const today = toISODate(new Date());
  const [draft, setDraft] = useState<MaterialRequestDraft>({
    projectId: prefill.projectId ?? "",
    itemId: prefill.itemId ?? "",
    quantity: "",
    neededBy: "",
    note: "",
  });
  const [errors, setErrors] = useState<MaterialRequestErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const sites = projects
    .filter((project) => project.status !== "completed")
    .sort((a, b) => a.name.localeCompare(b.name));
  const item = items.find((entry) => entry.id === draft.itemId);
  // What the site's own store holds of it already, when the site has a store.
  const store = locations.find((location) => location.project?.id === draft.projectId);
  const onSite =
    store && item
      ? (stock.find((level) => level.item.id === item.id && level.location.id === store.id)
          ?.quantity ?? 0)
      : null;

  const update = <K extends keyof MaterialRequestDraft>(key: K, value: MaterialRequestDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateMaterialRequest(draft, { unit: item?.unit, today });
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    create.mutate(toMaterialRequestInput(draft), {
      onSuccess: (request) => {
        onDone();
        toast.success(`${request.code} sent for approval`, {
          description: `${formatQuantity(request.quantity, request.item.unit)} of ${request.item.name} for ${request.project.name}`,
        });
      },
      onError: (error) =>
        setRefusal(
          error instanceof ApiError
            ? error.message
            : "The request wasn't sent. Check your connection and try again.",
        ),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="Site" required error={errors.projectId}>
          <Select
            value={draft.projectId}
            onChange={(event) => update("projectId", event.target.value)}
          >
            <option value="" disabled>
              Choose a site
            </option>
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Item" required error={errors.itemId}>
          <Select value={draft.itemId} onChange={(event) => update("itemId", event.target.value)}>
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
          label="Quantity"
          required
          error={errors.quantity}
          hint={
            store && item && onSite !== null
              ? `${formatQuantity(onSite, item.unit)} at ${store.name} now`
              : undefined
          }
        >
          <NumberInput
            value={draft.quantity}
            onValueChange={(value) => update("quantity", value)}
            decimals={item ? unitDecimals(item.unit) : 2}
            suffix={item?.unit.symbol}
          />
        </Field>

        <Field label="Needed by" required error={errors.neededBy}>
          <Input
            type="date"
            min={today}
            value={draft.neededBy}
            onChange={(event) => update("neededBy", event.target.value)}
          />
        </Field>

        <Field label="Note" error={errors.note} hint="What it's for, in a few words">
          <Textarea
            rows={2}
            maxLength={NOTE_LIMIT}
            value={draft.note}
            onChange={(event) => update("note", event.target.value)}
          />
        </Field>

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
