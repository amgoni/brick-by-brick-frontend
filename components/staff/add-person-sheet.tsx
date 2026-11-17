"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  EMPTY_PERSON,
  hasErrors,
  LIMITS,
  toStaffInput,
  validatePerson,
  type PersonDraft,
} from "@/components/staff/staff-rules";
import { EMPLOYMENT } from "@/components/staff/staff-status";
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
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { EmploymentType, Workplace } from "@/lib/api/types";
import { staffQueries, useAddPerson } from "@/lib/queries/staff";

interface AddPersonSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The new-person drawer: someone joining, on the payroll, on contract or by the day. */
export function AddPersonSheet({ open, onOpenChange }: AddPersonSheetProps) {
  const add = useAddPerson();
  return (
    <Sheet open={open} onOpenChange={(next) => (add.isPending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Add a person</SheetTitle>
          <SheetDescription>
            Someone joining the company. Crews clock in at the gate and don&rsquo;t need adding one
            by one.
          </SheetDescription>
        </SheetHeader>
        {/* Mounted only while open, so every person starts from a fresh form. */}
        <QueryBoundary fallback={<FormSkeleton />}>
          <PersonForm add={add} onDone={() => onOpenChange(false)} />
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

/** Head office first, then the yard, then the sites, as a select's options. */
export function WorkplaceOptions({ workplaces }: { workplaces: Workplace[] }) {
  const groups = [
    { label: "Offices and yard", kinds: ["office", "store"] },
    { label: "Sites", kinds: ["project"] },
  ];
  return groups.map((group) => (
    <optgroup key={group.label} label={group.label}>
      {workplaces
        .filter((place) => group.kinds.includes(place.kind))
        .map((place) => (
          <option key={place.id} value={place.id}>
            {place.name}
          </option>
        ))}
    </optgroup>
  ));
}

function PersonForm({ add, onDone }: { add: ReturnType<typeof useAddPerson>; onDone: () => void }) {
  const [{ data: workplaces }] = useSuspenseQueries({ queries: [staffQueries.workplaces()] });
  const [draft, setDraft] = useState(EMPTY_PERSON);
  const [errors, setErrors] = useState<Partial<Record<keyof PersonDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const update = <K extends keyof PersonDraft>(key: K, value: PersonDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validatePerson(draft);
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    add.mutate(toStaffInput(draft), {
      onSuccess: (person) => {
        onDone();
        toast.success(`${person.name} added`, {
          description: `${person.role} · ${person.workplace.name}`,
        });
      },
      onError: (error) =>
        setRefusal(
          error instanceof ApiError
            ? error.message
            : "They weren't added. Check your connection and try again.",
        ),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="Name" required error={errors.name}>
          <Input
            value={draft.name}
            maxLength={LIMITS.name}
            autoComplete="off"
            onChange={(event) => update("name", event.target.value)}
          />
        </Field>
        <Field label="Role" required error={errors.role}>
          <Input
            value={draft.role}
            maxLength={LIMITS.role}
            placeholder="Site engineer"
            onChange={(event) => update("role", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employed as" required error={errors.employment}>
            <Select
              value={draft.employment}
              onChange={(event) => update("employment", event.target.value as EmploymentType)}
            >
              <option value="" disabled>
                Choose
              </option>
              {Object.entries(EMPLOYMENT).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Phone" error={errors.phone}>
            <Input
              type="tel"
              inputMode="tel"
              value={draft.phone}
              maxLength={LIMITS.phone}
              onChange={(event) => update("phone", event.target.value)}
            />
          </Field>
        </div>
        <Field label="Based at" required error={errors.workplaceId}>
          <Select
            value={draft.workplaceId}
            onChange={(event) => update("workplaceId", event.target.value)}
          >
            <option value="" disabled>
              Choose a site, the yard or head office
            </option>
            <WorkplaceOptions workplaces={workplaces} />
          </Select>
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="They weren't added">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={add.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={add.isPending}>
          Add person
        </Button>
      </SheetFooter>
    </form>
  );
}
