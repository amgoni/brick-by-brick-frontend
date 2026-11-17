"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  SUPPLIER_LIMITS,
  toSupplierInput,
  validateSupplier,
  type SupplierDraft,
  type SupplierErrors,
} from "@/components/suppliers/supplier-rules";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
import { inventoryQueries } from "@/lib/queries/inventory";
import { supplierQueries, useCreateSupplier } from "@/lib/queries/suppliers";

interface AddSupplierSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The new-supplier drawer. A supplier starts under review until its documents are checked. */
export function AddSupplierSheet({ open, onOpenChange }: AddSupplierSheetProps) {
  const create = useCreateSupplier();
  return (
    <Sheet open={open} onOpenChange={(next) => (create.isPending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Add a supplier</SheetTitle>
          <SheetDescription>
            It&rsquo;s under review until its documents are checked. It can take orders meanwhile.
          </SheetDescription>
        </SheetHeader>
        {/* Mounted only while open, so every supplier starts from a fresh form. */}
        <QueryBoundary fallback={<FormSkeleton />}>
          <SupplierForm create={create} onDone={() => onOpenChange(false)} />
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

const EMPTY: SupplierDraft = {
  name: "",
  category: "",
  paymentTerms: "",
  contact: "",
  phone: "",
  email: "",
  note: "",
};

function SupplierForm({
  create,
  onDone,
}: {
  create: ReturnType<typeof useCreateSupplier>;
  onDone: () => void;
}) {
  const router = useRouter();
  const [{ data: suppliers }, { data: settings }] = useSuspenseQueries({
    queries: [supplierQueries.list(), inventoryQueries.purchasingSettings()],
  });
  const [draft, setDraft] = useState(EMPTY);
  const [errors, setErrors] = useState<SupplierErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const update = <K extends keyof SupplierDraft>(key: K, value: SupplierDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateSupplier(draft, { suppliers });
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    create.mutate(toSupplierInput(draft), {
      onSuccess: (supplier) => {
        onDone();
        toast.success(`${supplier.name} added`, {
          description: "Under review until its documents are checked.",
        });
        router.push(`/suppliers?supplier=${supplier.id}`);
      },
      onError: (error) =>
        setRefusal(
          error instanceof ApiError
            ? error.message
            : "The supplier wasn't added. Check your connection and try again.",
        ),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="Name" required error={errors.name}>
          <Input
            value={draft.name}
            maxLength={SUPPLIER_LIMITS.name}
            autoComplete="organization"
            onChange={(event) => update("name", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" required error={errors.category}>
            <Select
              value={draft.category}
              onChange={(event) => update("category", event.target.value)}
            >
              <option value="" disabled>
                Choose a category
              </option>
              {settings.supplierCategories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Payment terms" required error={errors.paymentTerms}>
            <Select
              value={draft.paymentTerms}
              onChange={(event) => update("paymentTerms", event.target.value)}
            >
              <option value="" disabled>
                Choose terms
              </option>
              {settings.supplierPaymentTerms.map((terms) => (
                <option key={terms} value={terms}>
                  {terms}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Contact" error={errors.contact} hint="Who to deal with, and their role.">
          <Input
            value={draft.contact}
            maxLength={SUPPLIER_LIMITS.contact}
            placeholder="Ibukun Salami, Key accounts"
            onChange={(event) => update("contact", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" error={errors.phone}>
            <Input
              type="tel"
              inputMode="tel"
              value={draft.phone}
              maxLength={SUPPLIER_LIMITS.phone}
              onChange={(event) => update("phone", event.target.value)}
            />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input
              type="email"
              value={draft.email}
              maxLength={SUPPLIER_LIMITS.email}
              onChange={(event) => update("email", event.target.value)}
            />
          </Field>
        </div>
        <Field
          label="Note for buyers"
          error={errors.note}
          hint={`${draft.note.length} of ${SUPPLIER_LIMITS.note} characters`}
        >
          <Textarea
            value={draft.note}
            maxLength={SUPPLIER_LIMITS.note}
            placeholder="What they supply, where they deliver, anything to watch for"
            onChange={(event) => update("note", event.target.value)}
          />
        </Field>
        <Alert tone="info">
          Bank details and compliance documents are added once they&rsquo;ve been checked.
        </Alert>
        {refusal && (
          <Alert tone="danger" role="alert" title="The supplier wasn't added">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={create.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Add supplier
        </Button>
      </SheetFooter>
    </form>
  );
}
