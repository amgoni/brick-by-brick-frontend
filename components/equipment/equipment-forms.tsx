"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { CalendarClock, Fuel, MapPin, Wrench } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  emptyMaintenance,
  hasErrors,
  LIMITS,
  toMaintenanceInput,
  toMoveInput,
  toServiceInput,
  toUsageInput,
  USAGE_WINDOW_DAYS,
  validateMaintenance,
  validateMove,
  validateService,
  validateUsage,
  type MaintenanceDraft,
  type MaintenanceErrors,
  type MoveDraft,
  type ServiceDraft,
  type UsageDraft,
} from "@/components/equipment/equipment-rules";
import { formatMeter, isOffHire, MAINTENANCE_KIND } from "@/components/equipment/equipment-status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Input, MoneyInput, NumberInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { EquipmentDetail, EquipmentLocationOption, MaintenanceKind } from "@/lib/api/types";
import { formatDate, formatNumber, toISODate } from "@/lib/format";
import {
  equipmentQueries,
  useLogMaintenance,
  useLogUsage,
  useMoveEquipment,
  useScheduleService,
} from "@/lib/queries/equipment";

/*
 * The forms on a machine. Each opener owns its dialog; the form inside mounts
 * only while it's open, so every opening starts afresh, and reads the clock
 * (today) in the browser. The panel they sit in stays mounted through a
 * write, so the answer always lands.
 */

/** Open/closed, reset when the page is hidden (it stays mounted after you leave). */
function useOpen() {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => () => setOpen(false), []);
  return [open, setOpen] as const;
}

/** The server's words when it refused, or a plain fallback. */
const refusedWith = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

const DAY_MS = 86_400_000;

/** A draft's state, its errors, and a setter that clears a field's error as it's edited. */
function useDraft<T extends object>(initial: T) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});
  const set = <K extends keyof T>(key: K, value: T[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };
  return { draft, errors, setErrors, set };
}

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

function Refusal({ title, message }: { title: string; message: string | null }) {
  if (!message) return null;
  return (
    <Alert tone="danger" role="alert" title={title}>
      {message}
    </Alert>
  );
}

/** The yard first, then the sites, as a select's options. */
export function LocationOptions({ locations }: { locations: EquipmentLocationOption[] }) {
  const yards = locations.filter((location) => location.kind === "store");
  const sites = locations.filter((location) => location.kind === "project");
  return (
    <>
      <optgroup label="Yard">
        {yards.map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}
          </option>
        ))}
      </optgroup>
      <optgroup label="Sites">
        {sites.map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}
          </option>
        ))}
      </optgroup>
    </>
  );
}

// ---------------------------------------------------------------------------
// Booking a service
// ---------------------------------------------------------------------------

export function ScheduleService({ item }: { item: EquipmentDetail }) {
  const [open, setOpen] = useOpen();
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <CalendarClock />
        Schedule service
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule a service</DialogTitle>
            <DialogDescription>
              {item.code} · {item.name}
              {item.nextService &&
                `. Replaces the one booked for ${formatDate(item.nextService.dueOn)}.`}
            </DialogDescription>
          </DialogHeader>
          <ServiceForm item={item} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function ServiceForm({ item, onDone }: { item: EquipmentDetail; onDone: () => void }) {
  const schedule = useScheduleService();
  const today = toISODate(new Date());
  const { draft, errors, setErrors, set } = useDraft<ServiceDraft>({
    dueOn: item.nextService?.dueOn ?? "",
    description: item.nextService?.description ?? "",
    dueAtReading: item.nextService?.dueAtReading?.toString() ?? "",
  });
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const onHours = item.meter?.unit === "hours";

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateService(draft, { today, item });
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    schedule.mutate(
      { id: item.id, input: toServiceInput(draft) },
      {
        onSuccess: (saved) => {
          onDone();
          toast.success(`${saved.code} service booked`, {
            description: saved.nextService
              ? `${saved.nextService.description}, ${formatDate(saved.nextService.dueOn)}`
              : undefined,
          });
        },
        onError: (error) => setRefusal(refusedWith(error, "It wasn't booked. Try again.")),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="What it is" required error={errors.description}>
          <Input
            value={draft.description}
            maxLength={LIMITS.service}
            placeholder="250-hour service"
            onChange={(event) => set("description", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Due on" required error={errors.dueOn}>
            <Input
              type="date"
              min={today}
              value={draft.dueOn}
              onChange={(event) => set("dueOn", event.target.value)}
            />
          </Field>
          {onHours && item.meter && (
            <Field
              label="Or at"
              error={errors.dueAtReading}
              hint={`Now ${formatMeter(item.meter)}. Whichever comes first.`}
            >
              <NumberInput
                value={draft.dueAtReading}
                onValueChange={(value) => set("dueAtReading", value)}
                suffix="h"
              />
            </Field>
          )}
        </div>
        <Refusal title="It wasn't booked" message={refusal} />
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={schedule.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={schedule.isPending}>
          Book service
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Moving it
// ---------------------------------------------------------------------------

export function MoveEquipment({ item }: { item: EquipmentDetail }) {
  const [open, setOpen] = useOpen();
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <MapPin />
        Move to site
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move {item.name}</DialogTitle>
            <DialogDescription>
              {item.code} is at {item.location.name}. On a site it&rsquo;s in use; back at the yard
              it&rsquo;s available.
            </DialogDescription>
          </DialogHeader>
          <QueryBoundary fallback={<FormSkeleton rows={2} />}>
            <MoveForm item={item} onDone={() => setOpen(false)} />
          </QueryBoundary>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MoveForm({ item, onDone }: { item: EquipmentDetail; onDone: () => void }) {
  const [{ data: locations }] = useSuspenseQueries({ queries: [equipmentQueries.locations()] });
  const move = useMoveEquipment();
  const { draft, errors, setErrors, set } = useDraft<MoveDraft>({
    locationId: "",
    operator: item.operator ?? "",
  });
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const others = locations.filter((location) => location.id !== item.location.id);
  const toYard = locations.find((location) => location.id === draft.locationId)?.kind === "store";

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateMove(draft, { item });
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    move.mutate(
      { id: item.id, input: toMoveInput(toYard ? { ...draft, operator: "" } : draft) },
      {
        onSuccess: (moved) => {
          onDone();
          toast.success(`${moved.code} moved to ${moved.location.name}`);
        },
        onError: (error) => setRefusal(refusedWith(error, "It wasn't moved. Try again.")),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="To" required error={errors.locationId}>
          <Select
            value={draft.locationId}
            onChange={(event) => set("locationId", event.target.value)}
          >
            <option value="" disabled>
              Choose a site or the yard
            </option>
            <LocationOptions locations={others} />
          </Select>
        </Field>
        {!toYard && (
          <Field label="Operator" hint="Who runs it there. Leave blank if nobody's assigned yet.">
            <Input
              value={draft.operator}
              maxLength={LIMITS.operator}
              onChange={(event) => set("operator", event.target.value)}
            />
          </Field>
        )}
        {item.hiredFrom && toYard && (
          <Alert tone="info">
            It stays on hire from {item.hiredFrom.name} at the yard. Off-hire it with them to stop
            the charges.
          </Alert>
        )}
        <Refusal title="It wasn't moved" message={refusal} />
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={move.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={move.isPending}>
          Move
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// A day's hours and diesel
// ---------------------------------------------------------------------------

export function LogUsage({ item }: { item: EquipmentDetail }) {
  const [open, setOpen] = useOpen();
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Fuel />
        Log fuel &amp; hours
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log fuel and hours</DialogTitle>
            <DialogDescription>
              {item.code} · {item.name}. Logging a day again adds to it: a second shift, a second
              fill.
            </DialogDescription>
          </DialogHeader>
          <UsageForm item={item} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function UsageForm({ item, onDone }: { item: EquipmentDetail; onDone: () => void }) {
  const log = useLogUsage();
  const now = new Date();
  const today = toISODate(now);
  const earliest = toISODate(now.getTime() - USAGE_WINDOW_DAYS * DAY_MS);
  const { draft, errors, setErrors, set } = useDraft<UsageDraft>({
    date: today,
    hours: "",
    litres: "",
  });
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateUsage(draft, { today, earliest });
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    const input = toUsageInput(draft);
    log.mutate(
      { id: item.id, input },
      {
        onSuccess: (saved) => {
          onDone();
          const day = saved.usage.find((entry) => entry.date === input.date);
          toast.success(`${saved.code}: ${formatDate(input.date, "short")} logged`, {
            description: day
              ? `${formatNumber(day.hours, { decimals: day.hours % 1 ? 1 : 0 })} h · ${formatNumber(day.litres)} litres that day`
              : undefined,
          });
        },
        onError: (error) => setRefusal(refusedWith(error, "Nothing was logged. Try again.")),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="Day" required error={errors.date}>
          <Input
            type="date"
            min={earliest}
            max={today}
            value={draft.date}
            onChange={(event) => set("date", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hours worked" error={errors.hours}>
            <NumberInput
              value={draft.hours}
              decimals={1}
              onValueChange={(value) => set("hours", value)}
              suffix="h"
            />
          </Field>
          <Field label="Diesel put in" error={errors.litres}>
            <NumberInput
              value={draft.litres}
              onValueChange={(value) => set("litres", value)}
              suffix="litres"
            />
          </Field>
        </div>
        <Refusal title="Nothing was logged" message={refusal} />
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={log.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={log.isPending}>
          Log
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// A service, a repair or a breakdown
// ---------------------------------------------------------------------------

interface LogMaintenanceProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The machine to start on; any can be picked. */
  equipmentId?: string | null;
  kind?: MaintenanceKind;
}

/** From the page header (any machine), or a machine's panel ("Log repair"). */
export function LogMaintenanceDialog({
  open,
  onOpenChange,
  equipmentId,
  kind,
}: LogMaintenanceProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log maintenance</DialogTitle>
          <DialogDescription>
            A service, a repair, or a breakdown. It goes in the machine&rsquo;s log.
          </DialogDescription>
        </DialogHeader>
        <QueryBoundary fallback={<FormSkeleton rows={4} />}>
          <MaintenanceForm
            equipmentId={equipmentId ?? ""}
            kind={kind}
            onDone={() => onOpenChange(false)}
          />
        </QueryBoundary>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Log repair", shown while a machine is off hire. Render it whatever the
 * status: a repair that puts the machine back to work takes the button away,
 * and if the dialog went with it, the answer would land on an unmounted form
 * (no toast, and the dialog never closes). Only the button comes and goes.
 */
export function LogRepair({ item }: { item: EquipmentDetail }) {
  const [open, setOpen] = useOpen();
  return (
    <>
      {isOffHire(item.status) && (
        <Button size="sm" onClick={() => setOpen(true)}>
          <Wrench />
          Log repair
        </Button>
      )}
      <LogMaintenanceDialog
        open={open}
        onOpenChange={setOpen}
        equipmentId={item.id}
        kind="repair"
      />
    </>
  );
}

function MaintenanceForm({
  equipmentId,
  kind,
  onDone,
}: {
  equipmentId: string;
  kind?: MaintenanceKind;
  onDone: () => void;
}) {
  const [{ data: equipment }] = useSuspenseQueries({ queries: [equipmentQueries.list()] });
  const log = useLogMaintenance();
  const today = toISODate(new Date());
  const { draft, errors, setErrors, set } = useDraft<MaintenanceDraft>({
    ...emptyMaintenance(
      equipment.some((item) => item.id === equipmentId) ? equipmentId : "",
      today,
    ),
    ...(kind && { kind }),
  });
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const machine = equipment.find((item) => item.id === draft.equipmentId);
  const breakdown = draft.kind === "breakdown";

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found: MaintenanceErrors = validateMaintenance(draft, { today });
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    const input = toMaintenanceInput(draft);
    log.mutate(
      { id: draft.equipmentId, input },
      {
        onSuccess: (saved) => {
          onDone();
          toast.success(
            `${saved.code}: ${MAINTENANCE_KIND[input.kind].short.toLowerCase()} logged`,
            {
              description:
                input.kind === "breakdown"
                  ? `${saved.name} is off hire.`
                  : input.kind === "repair" && input.backInService && !isOffHire(saved.status)
                    ? `${saved.name} is back to work.`
                    : input.description,
            },
          );
        },
        onError: (error) => setRefusal(refusedWith(error, "Nothing was logged. Try again.")),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="Equipment" required error={errors.equipmentId}>
          <Select
            value={draft.equipmentId}
            onChange={(event) => set("equipmentId", event.target.value)}
          >
            <option value="" disabled>
              Choose
            </option>
            {equipment.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} · {item.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="What happened"
            required
            error={errors.kind}
            hint={draft.kind ? MAINTENANCE_KIND[draft.kind].hint : undefined}
          >
            <Select
              value={draft.kind}
              onChange={(event) => set("kind", event.target.value as MaintenanceKind)}
            >
              <option value="" disabled>
                Choose
              </option>
              {Object.entries(MAINTENANCE_KIND).map(([value, view]) => (
                <option key={value} value={value}>
                  {view.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="On" required error={errors.date}>
            <Input
              type="date"
              max={today}
              value={draft.date}
              onChange={(event) => set("date", event.target.value)}
            />
          </Field>
        </div>
        <Field
          label={breakdown ? "What went wrong" : "What was done"}
          required
          error={errors.description}
        >
          <Input
            value={draft.description}
            maxLength={LIMITS.description}
            placeholder={
              breakdown ? "Hydraulic hose failure on the tipping ram" : "Oil and filters changed"
            }
            onChange={(event) => set("description", event.target.value)}
          />
        </Field>

        {breakdown ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="How bad" required>
              <Select
                value={draft.breakdownStatus}
                onChange={(event) =>
                  set("breakdownStatus", event.target.value as MaintenanceDraft["breakdownStatus"])
                }
              >
                <option value="maintenance">In for repair</option>
                <option value="out_of_service">Out of service</option>
              </Select>
            </Field>
            {draft.breakdownStatus === "maintenance" && (
              <Field label="Expected back" error={errors.backOn} hint="If anyone knows.">
                <Input
                  type="date"
                  min={today}
                  value={draft.backOn}
                  onChange={(event) => set("backOn", event.target.value)}
                />
              </Field>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Done by" error={errors.by}>
              <Input
                value={draft.by}
                maxLength={LIMITS.by}
                placeholder="Yard workshop"
                onChange={(event) => set("by", event.target.value)}
              />
            </Field>
            <Field label="Cost" error={errors.cost}>
              <MoneyInput value={draft.cost} onValueChange={(value) => set("cost", value)} />
            </Field>
          </div>
        )}

        {draft.kind === "service" && (
          <fieldset className="flex flex-col gap-4 rounded-lg border border-line p-4">
            <legend className="px-1 text-sm font-medium text-ink-2">
              Next service <span className="font-normal text-ink-3">(optional)</span>
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="What it is" error={errors.nextDescription}>
                <Input
                  value={draft.nextDescription}
                  maxLength={LIMITS.service}
                  placeholder="250-hour service"
                  onChange={(event) => set("nextDescription", event.target.value)}
                />
              </Field>
              <Field label="Due on" error={errors.nextDueOn}>
                <Input
                  type="date"
                  min={today}
                  value={draft.nextDueOn}
                  onChange={(event) => set("nextDueOn", event.target.value)}
                />
              </Field>
            </div>
            <p className="text-sm text-ink-3">Leave it blank and none is booked.</p>
          </fieldset>
        )}

        {draft.kind === "repair" && machine && isOffHire(machine.status) && (
          <label className="flex items-center gap-2.5 text-md">
            <Checkbox
              checked={draft.backInService}
              onCheckedChange={(checked) => set("backInService", checked === true)}
            />
            Fit to work again: back{" "}
            {machine.location.kind === "project" ? "in use on site" : "to available at the yard"}
          </label>
        )}

        <Refusal title="Nothing was logged" message={refusal} />
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={log.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={log.isPending}>
          {breakdown ? "Take off hire" : "Log it"}
        </Button>
      </DialogFooter>
    </form>
  );
}
