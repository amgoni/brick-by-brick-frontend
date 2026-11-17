"use client";

import { useQuery, useSuspenseQueries } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import {
  EMPTY_LEAD,
  hasErrors,
  LEAD_SOURCES,
  toLeadInput,
  validateLead,
  type LeadDraft,
} from "@/components/clients/client-rules";
import { QueryBoundary } from "@/components/data/query-boundary";
import { RESERVATION_FEE_RATE } from "@/components/properties/property-rules";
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
import { Input, MoneyInput } from "@/components/ui/input";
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
import type { Lead, LeadSource, LeadStage } from "@/lib/api/types";
import {
  formatCount,
  formatDate,
  formatDateTime,
  formatMoney,
  formatMoneyCompact,
  formatRelativeDay,
  toISODate,
} from "@/lib/format";
import { useCreateLead, useLeadStep, useLeads } from "@/lib/queries/clients";
import { propertyQueries } from "@/lib/queries/properties";
import { capitalize, parseNumber } from "@/lib/utils";

const STAGES: { stage: LeadStage; label: string; next: string }[] = [
  { stage: "enquiry", label: "New enquiry", next: "Book viewing" },
  { stage: "viewing", label: "Site viewing", next: "Send offer" },
  { stage: "offer", label: "Offer sent", next: "Reserve unit" },
  { stage: "reserved", label: "Reserved", next: "Convert to sale" },
];

const refusedWith = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

/** The Sales pipeline tab: enquiries for units, from first contact to a reservation. */
export function SalesPipeline() {
  return (
    <QueryBoundary
      fallback={
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))] gap-3">
          {STAGES.map(({ stage }) => (
            <Skeleton key={stage} className="h-80 rounded-xl" />
          ))}
        </div>
      }
    >
      <Pipeline />
    </QueryBoundary>
  );
}

type Step = { lead: Lead; step: "viewing" | "reserve" } | null;

/*
 * Every dialog lives here, not on a card: a step moves its card to the next
 * column, which mounts it afresh, and a dialog on the old card would lose the
 * answer.
 */
function Pipeline() {
  const { data: leads } = useLeads();
  const move = useLeadStep();
  const [step, setStep] = useState<Step>(null);
  const [adding, setAdding] = useState(false);
  useLayoutEffect(
    () => () => {
      setStep(null);
      setAdding(false);
    },
    [],
  );
  const now = new Date();

  const sendOffer = (lead: Lead) =>
    move.mutate(
      { step: "offer", id: lead.id },
      {
        onSuccess: (updated) =>
          toast.success(`Offer sent to ${updated.name}`, {
            description: "Recorded; the offer letter itself is sent outside the app for now.",
          }),
        onError: (error) =>
          toast.error(`${lead.name} wasn't moved on`, {
            description: refusedWith(error, "Something went wrong. Try again."),
          }),
      },
    );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[70ch] text-md text-ink-3">
          Property enquiries from first contact to reservation. Reserving here holds the unit on the
          Properties stacking plan; the sale is recorded there.
        </p>
        <Button onClick={() => setAdding(true)}>
          <Plus />
          New enquiry
        </Button>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))] items-start gap-3">
        {STAGES.map(({ stage, label, next }) => {
          const inStage = leads.filter((lead) => lead.stage === stage);
          const value = inStage.reduce((sum, lead) => sum + lead.budget, 0);
          return (
            <section
              key={stage}
              aria-label={label}
              className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface-muted p-2.5"
            >
              <header className="flex items-baseline justify-between gap-3 px-1.5 pt-1">
                <h2 className="text-md font-semibold">
                  {label}{" "}
                  <span className="font-medium text-ink-3 tabular-nums">{inStage.length}</span>
                </h2>
                <span className="text-sm text-ink-3 tabular-nums">{formatMoneyCompact(value)}</span>
              </header>
              {inStage.length === 0 && (
                <p className="px-1.5 pb-1.5 text-sm text-ink-3">None at the moment.</p>
              )}
              {inStage.map((lead) => (
                <article
                  key={lead.id}
                  className="flex flex-col gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{lead.name}</span>
                    <span className="text-md font-medium tabular-nums">
                      {formatMoneyCompact(lead.budget)}
                    </span>
                  </div>
                  <div className="text-md text-ink-2">
                    {lead.development.name} · {lead.unit ? lead.unit.name : lead.interest}
                  </div>
                  <div className="text-sm text-ink-3">
                    {LEAD_SOURCES[lead.source]} · {touch(lead, now)}
                  </div>
                  <div className="mt-1">
                    {stage === "enquiry" && (
                      <Button size="sm" onClick={() => setStep({ lead, step: "viewing" })}>
                        {next}
                      </Button>
                    )}
                    {stage === "viewing" && (
                      <Button
                        size="sm"
                        loading={move.isPending && move.variables?.id === lead.id}
                        onClick={() => sendOffer(lead)}
                      >
                        {next}
                      </Button>
                    )}
                    {stage === "offer" && (
                      <Button size="sm" onClick={() => setStep({ lead, step: "reserve" })}>
                        {next}
                      </Button>
                    )}
                    {stage === "reserved" && lead.unit && (
                      <Button size="sm" asChild>
                        <Link
                          href={`/properties?development=${lead.development.id}&unit=${lead.unit.id}`}
                        >
                          {next}
                          <ArrowRight />
                        </Link>
                      </Button>
                    )}
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>

      <ViewingDialog
        lead={step?.step === "viewing" ? step.lead : null}
        onClose={() => setStep(null)}
        move={move}
      />
      <ReserveForLeadDialog
        lead={step?.step === "reserve" ? step.lead : null}
        onClose={() => setStep(null)}
        move={move}
      />
      <NewEnquirySheet open={adding} onOpenChange={setAdding} />
    </>
  );
}

/** What happened last, or what's next: "2 hours ago", "Viewing tomorrow, 11:00 AM", "Offer sent 7 Nov". */
function touch(lead: Lead, now: Date): string {
  if (lead.stage === "viewing" && lead.viewingAt)
    return `Viewing ${formatDateTime(lead.viewingAt, now)}`;
  if (lead.stage === "offer" && lead.offerSentOn)
    return `Offer sent ${formatDate(lead.offerSentOn, "short")}`;
  if (lead.stage === "reserved") return `Reserved ${formatRelativeDay(lead.updatedAt, now)}`;
  return capitalize(formatRelativeDay(lead.updatedAt, now));
}

function ViewingDialog({
  lead,
  onClose,
  move,
}: {
  lead: Lead | null;
  onClose: () => void;
  move: ReturnType<typeof useLeadStep>;
}) {
  const [when, setWhen] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(lead);
  if (lead && lead.id !== shown?.id) {
    setShown(lead);
    setWhen("");
    setError(null);
  }
  const min = `${toISODate(new Date())}T00:00`;

  const book = () => {
    if (!lead) return;
    // datetime-local is wall-clock time; the app's is Lagos (UTC+1, no daylight saving).
    const at = when ? new Date(`${when}:00+01:00`) : null;
    if (!at || Number.isNaN(at.getTime())) {
      setError("Pick the day and time.");
      return;
    }
    if (at.getTime() < Date.now()) {
      setError("Pick a time from now on.");
      return;
    }
    move.mutate(
      { step: "viewing", id: lead.id, at: at.toISOString() },
      {
        onSuccess: (updated) => {
          onClose();
          toast.success(`Viewing booked with ${updated.name}`, {
            description: updated.viewingAt ? formatDateTime(updated.viewingAt) : undefined,
          });
        },
        onError: (failure) => setError(refusedWith(failure, "It wasn't booked. Try again.")),
      },
    );
  };

  return (
    <Dialog open={Boolean(lead)} onOpenChange={(open) => !open && !move.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Book a viewing</DialogTitle>
          <DialogDescription>
            {shown?.name} · {shown?.development.name}, {shown?.interest}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="When" required error={error ?? undefined} hint="Lagos time.">
            <Input
              type="datetime-local"
              min={min}
              value={when}
              onChange={(event) => {
                setWhen(event.target.value);
                setError(null);
              }}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={move.isPending}>Cancel</Button>
          </DialogClose>
          <Button variant="primary" loading={move.isPending} onClick={book}>
            Book viewing
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReserveForLeadDialog({
  lead,
  onClose,
  move,
}: {
  lead: Lead | null;
  onClose: () => void;
  move: ReturnType<typeof useLeadStep>;
}) {
  const [shown, setShown] = useState(lead);
  if (lead && lead.id !== shown?.id) setShown(lead);
  return (
    <Dialog open={Boolean(lead)} onOpenChange={(open) => !open && !move.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reserve a unit for {shown?.name}</DialogTitle>
          <DialogDescription>
            In {shown?.development.name}. They become a client, and the unit is held for 14 days.
          </DialogDescription>
        </DialogHeader>
        {lead && <ReserveForm key={lead.id} lead={lead} move={move} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ReserveForm({
  lead,
  move,
  onDone,
}: {
  lead: Lead;
  move: ReturnType<typeof useLeadStep>;
  onDone: () => void;
}) {
  const units = useQuery(propertyQueries.units(lead.development.id));
  const available = (units.data ?? []).filter((unit) => unit.status === "available");
  const [unitId, setUnitId] = useState("");
  const [fee, setFee] = useState("");
  const [errors, setErrors] = useState<{ unitId?: string; fee?: string }>({});
  const [refusal, setRefusal] = useState<string | null>(null);

  const chooseUnit = (id: string) => {
    setUnitId(id);
    const unit = available.find((entry) => entry.id === id);
    if (unit && !fee) setFee(String(Math.round(unit.listPrice * RESERVATION_FEE_RATE)));
    setErrors((current) => ({ ...current, unitId: undefined }));
  };

  const reserve = () => {
    setRefusal(null);
    const found = {
      unitId: unitId ? undefined : "Choose the unit.",
      fee: parseNumber(fee) === null ? "Enter the fee received, or 0." : undefined,
    };
    if (found.unitId || found.fee) {
      setErrors(found);
      return;
    }
    move.mutate(
      { step: "reserve", id: lead.id, unitId, fee: parseNumber(fee) ?? 0 },
      {
        onSuccess: (updated) => {
          onDone();
          toast.success(`${updated.unit?.name ?? "The unit"} reserved for ${updated.name}`, {
            description: "They're a client now, and the unit is held on the stacking plan.",
          });
        },
        onError: (error) => setRefusal(refusedWith(error, "It wasn't reserved. Try again.")),
      },
    );
  };

  return (
    <>
      <DialogBody>
        <Field label="Unit" required error={errors.unitId}>
          <Select
            value={unitId}
            disabled={units.isPending}
            onChange={(event) => chooseUnit(event.target.value)}
          >
            <option value="" disabled>
              {units.isPending
                ? "Loading units…"
                : `Choose from ${formatCount(available.length, "available unit")}`}
            </option>
            {available.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.code} · {unit.type} · {formatMoney(unit.listPrice)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Reservation fee received"
          required
          error={errors.fee}
          hint="Usually 5% of the price."
        >
          <MoneyInput
            value={fee}
            onValueChange={(value) => {
              setFee(value);
              setErrors((current) => ({ ...current, fee: undefined }));
            }}
          />
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="It wasn't reserved">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={move.isPending}>Cancel</Button>
        </DialogClose>
        <Button variant="primary" loading={move.isPending} onClick={reserve}>
          Reserve
        </Button>
      </DialogFooter>
    </>
  );
}

function NewEnquirySheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const create = useCreateLead();
  return (
    <Sheet open={open} onOpenChange={(next) => (create.isPending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>New enquiry</SheetTitle>
          <SheetDescription>
            Someone interested in a unit. They become a client when one&rsquo;s reserved.
          </SheetDescription>
        </SheetHeader>
        <QueryBoundary
          fallback={
            <SheetBody>
              <Skeleton className="h-60" />
            </SheetBody>
          }
        >
          <EnquiryForm create={create} onDone={() => onOpenChange(false)} />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function EnquiryForm({
  create,
  onDone,
}: {
  create: ReturnType<typeof useCreateLead>;
  onDone: () => void;
}) {
  const [{ data: developments }] = useSuspenseQueries({
    queries: [propertyQueries.developments()],
  });
  const [draft, setDraft] = useState(EMPTY_LEAD);
  const [errors, setErrors] = useState<Partial<Record<keyof LeadDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const update = <K extends keyof LeadDraft>(key: K, value: LeadDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateLead(draft);
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    create.mutate(toLeadInput(draft), {
      onSuccess: (lead) => {
        onDone();
        toast.success(`${lead.name} added to the pipeline`, {
          description: `${lead.development.name} · ${lead.interest}`,
        });
      },
      onError: (error) => setRefusal(refusedWith(error, "The enquiry wasn't added. Try again.")),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="Name" required error={errors.name}>
          <Input
            value={draft.name}
            maxLength={120}
            onChange={(event) => update("name", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" error={errors.phone}>
            <Input
              type="tel"
              inputMode="tel"
              value={draft.phone}
              maxLength={20}
              onChange={(event) => update("phone", event.target.value)}
            />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input
              type="email"
              value={draft.email}
              maxLength={254}
              onChange={(event) => update("email", event.target.value)}
            />
          </Field>
        </div>
        <Field label="Development" required error={errors.developmentId}>
          <Select
            value={draft.developmentId}
            onChange={(event) => update("developmentId", event.target.value)}
          >
            <option value="" disabled>
              Choose
            </option>
            {developments.map((development) => (
              <option key={development.id} value={development.id}>
                {development.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Looking for" required error={errors.interest}>
          <Input
            value={draft.interest}
            maxLength={80}
            placeholder="3-bed apartment"
            onChange={(event) => update("interest", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Budget" required error={errors.budget}>
            <MoneyInput value={draft.budget} onValueChange={(value) => update("budget", value)} />
          </Field>
          <Field label="Found us through" required error={errors.source}>
            <Select
              value={draft.source}
              onChange={(event) => update("source", event.target.value as LeadSource)}
            >
              <option value="" disabled>
                Choose
              </option>
              {Object.entries(LEAD_SOURCES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {refusal && (
          <Alert tone="danger" role="alert" title="The enquiry wasn't added">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={create.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Add enquiry
        </Button>
      </SheetFooter>
    </form>
  );
}
