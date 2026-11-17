"use client";

import { useQuery, useSuspenseQueries } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  hasErrors,
  INSTALMENT_CHOICES,
  reserveDraft,
  toReserveInput,
  toSellInput,
  validateReserve,
  validateSale,
  type ReserveDraft,
  type SaleDraft,
} from "@/components/properties/property-rules";
import { UNIT_STATUS } from "@/components/properties/property-status";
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
import { MoneyInput } from "@/components/ui/input";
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
import type { Client, Person, PropertyUnit } from "@/lib/api/types";
import { formatDate, formatMoney } from "@/lib/format";
import { clientQueries } from "@/lib/queries/clients";
import { peopleQueries } from "@/lib/queries/people";
import { propertyQueries, useUnitAction } from "@/lib/queries/properties";

const refusedWith = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

function FormSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-4 p-5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-control" />
        </div>
      ))}
    </div>
  );
}

/** Property buyers first (they're who units go to), then everyone else. */
function ClientOptions({ clients }: { clients: Client[] }) {
  const buyers = clients.filter((client) => client.kind === "buyer");
  const others = clients.filter((client) => client.kind !== "buyer");
  return (
    <>
      <optgroup label="Property buyers">
        {buyers.map((client) => (
          <option key={client.id} value={client.id}>
            {client.name}
          </option>
        ))}
      </optgroup>
      <optgroup label="Contract clients">
        {others.map((client) => (
          <option key={client.id} value={client.id}>
            {client.name}
          </option>
        ))}
      </optgroup>
    </>
  );
}

function AgentField({
  people,
  value,
  onChange,
}: {
  people: Person[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label="Agent" hint="Left as you, unless someone else made the sale.">
      <Select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Me</option>
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name} · {person.role}
          </option>
        ))}
      </Select>
    </Field>
  );
}

// ---------------------------------------------------------------------------
// Recording a sale
// ---------------------------------------------------------------------------

export interface SalePrefill {
  developmentId?: string;
  unitId?: string;
}

interface SaleSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefill: SalePrefill;
}

/**
 * The record-sale drawer, from the header (any unit) or a unit's panel
 * ("Convert to sale"). It lives with the page, not the panel: a sale changes
 * the panel's buttons, and the answer has to land somewhere still mounted.
 */
export function SaleSheet({ open, onOpenChange, prefill }: SaleSheetProps) {
  const sell = useUnitAction();
  return (
    <Sheet open={open} onOpenChange={(next) => (sell.isPending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Record a sale</SheetTitle>
          <SheetDescription>
            An available unit, or a reserved one to whoever reserved it. Instalments are invoiced
            from Invoices.
          </SheetDescription>
        </SheetHeader>
        <QueryBoundary fallback={<FormSkeleton rows={6} />}>
          <SaleForm sell={sell} prefill={prefill} onDone={() => onOpenChange(false)} />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function SaleForm({
  sell,
  prefill,
  onDone,
}: {
  sell: ReturnType<typeof useUnitAction>;
  prefill: SalePrefill;
  onDone: () => void;
}) {
  const [{ data: developments }, { data: clients }, { data: people }] = useSuspenseQueries({
    queries: [propertyQueries.developments(), clientQueries.list(), peopleQueries.list()],
  });
  const [draft, setDraft] = useState<SaleDraft>(() => ({
    developmentId: prefill.developmentId ?? developments[0]?.id ?? "",
    unitId: prefill.unitId ?? "",
    clientId: "",
    price: "",
    instalments: "4",
    agentId: "",
  }));
  // The chosen development's units, fetched as it changes (and cached by the plan already).
  const units = useQuery(propertyQueries.units(draft.developmentId));
  const forSale = (units.data ?? []).filter(
    (unit) => unit.status === "available" || unit.status === "reserved",
  );
  const unit = forSale.find((entry) => entry.id === draft.unitId);
  const [errors, setErrors] = useState<Partial<Record<keyof SaleDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  // A prefilled unit fills in its buyer and price once its development's units arrive.
  const [filledFor, setFilledFor] = useState<string | null>(null);
  if (unit && filledFor !== unit.id) {
    setFilledFor(unit.id);
    setDraft((current) => ({
      ...current,
      price: current.price || String(unit.listPrice),
      clientId: unit.client?.id ?? current.clientId,
      agentId: unit.agent?.id ?? current.agentId,
    }));
  }

  const update = <K extends keyof SaleDraft>(key: K, value: SaleDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const chooseUnit = (unitId: string) => {
    const next = forSale.find((entry) => entry.id === unitId);
    setDraft((current) => ({
      ...current,
      unitId,
      price: next ? String(next.listPrice) : current.price,
      clientId: next?.client?.id ?? current.clientId,
    }));
    setFilledFor(unitId);
    setErrors((current) => ({
      ...current,
      unitId: undefined,
      price: undefined,
      clientId: undefined,
    }));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateSale(draft, { unit });
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    sell.mutate(
      { action: "sell", id: draft.unitId, input: toSellInput(draft) },
      {
        onSuccess: (sold) => {
          onDone();
          toast.success(`${sold.code} sold to ${sold.client?.name ?? "the buyer"}`, {
            description: sold.sale
              ? `${formatMoney(sold.sale.price)} over ${sold.sale.instalments} ${sold.sale.instalments === 1 ? "payment" : "instalments"}.`
              : undefined,
          });
        },
        onError: (error) => setRefusal(refusedWith(error, "The sale wasn't recorded. Try again.")),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Development" required error={errors.developmentId}>
            <Select
              value={draft.developmentId}
              onChange={(event) => {
                update("developmentId", event.target.value);
                update("unitId", "");
              }}
            >
              {developments.map((development) => (
                <option key={development.id} value={development.id}>
                  {development.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Unit" required error={errors.unitId}>
            <Select
              value={draft.unitId}
              disabled={units.isPending}
              onChange={(event) => chooseUnit(event.target.value)}
            >
              <option value="" disabled>
                {units.isPending ? "Loading units…" : "Choose a unit"}
              </option>
              {forSale.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.code} · {entry.type}
                  {entry.status === "reserved" ? ` · reserved for ${entry.client?.name}` : ""}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {unit && (
          <p className="text-sm text-ink-3">
            {UNIT_STATUS[unit.status].label} · {unit.location} · {unit.size} · list{" "}
            {formatMoney(unit.listPrice)}
            {unit.reservation &&
              `. The ${formatMoney(unit.reservation.fee)} reservation fee counts towards the price.`}
          </p>
        )}
        <Field
          label="Buyer"
          required
          error={errors.clientId}
          hint="Someone new? Add them in Clients first."
        >
          <Select
            value={draft.clientId}
            onChange={(event) => update("clientId", event.target.value)}
          >
            <option value="" disabled>
              Choose the buyer
            </option>
            <ClientOptions clients={clients} />
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Agreed price" required error={errors.price}>
            <MoneyInput value={draft.price} onValueChange={(value) => update("price", value)} />
          </Field>
          <Field label="Payment plan" required error={errors.instalments}>
            <Select
              value={draft.instalments}
              onChange={(event) => update("instalments", event.target.value)}
            >
              {INSTALMENT_CHOICES.map((count) => (
                <option key={count} value={count}>
                  {count === 1 ? "Outright, one payment" : `${count} instalments`}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <AgentField
          people={people}
          value={draft.agentId}
          onChange={(value) => update("agentId", value)}
        />
        {refusal && (
          <Alert tone="danger" role="alert" title="The sale wasn't recorded">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={sell.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={sell.isPending}>
          Record sale
        </Button>
      </SheetFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Reserving, and releasing
// ---------------------------------------------------------------------------

interface UnitDialogProps {
  unit: PropertyUnit;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: ReturnType<typeof useUnitAction>;
}

export function ReserveDialog({ unit, open, onOpenChange, action }: UnitDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !action.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reserve {unit.code}</DialogTitle>
          <DialogDescription>
            {unit.type} · {formatMoney(unit.listPrice)}. The hold lapses in 14 days unless
            it&rsquo;s sold.
          </DialogDescription>
        </DialogHeader>
        <QueryBoundary fallback={<FormSkeleton rows={3} />}>
          <ReserveForm unit={unit} action={action} onDone={() => onOpenChange(false)} />
        </QueryBoundary>
      </DialogContent>
    </Dialog>
  );
}

function ReserveForm({
  unit,
  action,
  onDone,
}: {
  unit: PropertyUnit;
  action: ReturnType<typeof useUnitAction>;
  onDone: () => void;
}) {
  const [{ data: clients }, { data: people }] = useSuspenseQueries({
    queries: [clientQueries.list(), peopleQueries.list()],
  });
  const [draft, setDraft] = useState<ReserveDraft>(() => reserveDraft(unit));
  const [errors, setErrors] = useState<Partial<Record<keyof ReserveDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const update = <K extends keyof ReserveDraft>(key: K, value: ReserveDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateReserve(draft);
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    action.mutate(
      { action: "reserve", id: unit.id, input: toReserveInput(draft) },
      {
        onSuccess: (held) => {
          onDone();
          toast.success(`${held.code} reserved for ${held.client?.name ?? "the buyer"}`, {
            description: held.reservation
              ? `Held until ${formatDate(held.reservation.until)}.`
              : undefined,
          });
        },
        onError: (error) => setRefusal(refusedWith(error, "It wasn't reserved. Try again.")),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field
          label="For"
          required
          error={errors.clientId}
          hint="Someone new? Add them in Clients first."
        >
          <Select
            value={draft.clientId}
            onChange={(event) => update("clientId", event.target.value)}
          >
            <option value="" disabled>
              Choose the buyer
            </option>
            <ClientOptions clients={clients} />
          </Select>
        </Field>
        <Field
          label="Reservation fee received"
          required
          error={errors.fee}
          hint="Usually 5% of the price. It counts towards the sale."
        >
          <MoneyInput value={draft.fee} onValueChange={(value) => update("fee", value)} />
        </Field>
        <AgentField
          people={people}
          value={draft.agentId}
          onChange={(value) => update("agentId", value)}
        />
        {refusal && (
          <Alert tone="danger" role="alert" title="It wasn't reserved">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={action.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={action.isPending}>
          Reserve
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ReleaseDialog({ unit, open, onOpenChange, action }: UnitDialogProps) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const release = () => {
    setRefusal(null);
    action.mutate(
      { action: "release", id: unit.id },
      {
        onSuccess: (freed) => {
          onOpenChange(false);
          toast.success(`${freed.code} is available again`);
        },
        onError: (error) => setRefusal(refusedWith(error, "It wasn't released. Try again.")),
      },
    );
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !action.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Release {unit.code}?</DialogTitle>
          <DialogDescription>
            {unit.client
              ? `${unit.client.name}'s hold ends now, and the unit goes back on sale.`
              : "The hold ends now, and the unit goes back on sale."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {unit.reservation && unit.reservation.fee > 0 && (
            <p className="text-md text-ink-2">
              Refunding the {formatMoney(unit.reservation.fee)} fee, if it&rsquo;s owed, is done
              outside the app for now.
            </p>
          )}
          {refusal && (
            <Alert tone="danger" role="alert" title="It wasn't released">
              {refusal}
            </Alert>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={action.isPending}>Keep the reservation</Button>
          </DialogClose>
          <Button variant="danger" loading={action.isPending} onClick={release}>
            Release
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
