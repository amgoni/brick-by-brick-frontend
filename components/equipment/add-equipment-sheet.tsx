"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { LocationOptions } from "@/components/equipment/equipment-forms";
import {
  EMPTY_EQUIPMENT,
  hasErrors,
  LIMITS,
  PLANT_HIRE,
  toEquipmentInput,
  validateEquipment,
  type EquipmentDraft,
  type EquipmentErrors,
} from "@/components/equipment/equipment-rules";
import { METER_UNIT } from "@/components/equipment/equipment-status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input, MoneyInput, NumberInput } from "@/components/ui/input";
import { Segmented, SegmentedItem } from "@/components/ui/segmented";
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
import type { MeterUnit } from "@/lib/api/types";
import { toISODate } from "@/lib/format";
import { equipmentQueries, useCreateEquipment } from "@/lib/queries/equipment";
import { supplierQueries } from "@/lib/queries/suppliers";

interface AddEquipmentSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The new-equipment drawer: something bought, or taken on hire. */
export function AddEquipmentSheet({ open, onOpenChange }: AddEquipmentSheetProps) {
  const create = useCreateEquipment();
  return (
    <Sheet open={open} onOpenChange={(next) => (create.isPending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Add equipment</SheetTitle>
          <SheetDescription>
            Plant you own or have on hire. It gets the next code, like{" "}
            <span className="whitespace-nowrap">EQ-015</span>.
          </SheetDescription>
        </SheetHeader>
        {/* Mounted only while open, so every machine starts from a fresh form. */}
        <QueryBoundary fallback={<FormSkeleton />}>
          <EquipmentForm create={create} onDone={() => onOpenChange(false)} />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function FormSkeleton() {
  return (
    <SheetBody>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-control" />
        </div>
      ))}
    </SheetBody>
  );
}

function EquipmentForm({
  create,
  onDone,
}: {
  create: ReturnType<typeof useCreateEquipment>;
  onDone: () => void;
}) {
  const router = useRouter();
  const [{ data: locations }, { data: suppliers }] = useSuspenseQueries({
    queries: [equipmentQueries.locations(), supplierQueries.list()],
  });
  const [draft, setDraft] = useState(EMPTY_EQUIPMENT);
  const [errors, setErrors] = useState<EquipmentErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const today = toISODate(new Date());
  const hirers = suppliers.filter(
    (supplier) => supplier.category === PLANT_HIRE && supplier.status !== "blocked",
  );
  const hired = draft.ownership === "hired";

  const update = <K extends keyof EquipmentDraft>(key: K, value: EquipmentDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateEquipment(draft, { today });
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    create.mutate(toEquipmentInput(draft), {
      onSuccess: (item) => {
        onDone();
        toast.success(`${item.code} added`, {
          description: `${item.name} · ${item.location.name}`,
        });
        router.push(`/equipment?equipment=${item.id}`);
      },
      onError: (error) =>
        setRefusal(
          error instanceof ApiError
            ? error.message
            : "The equipment wasn't added. Check your connection and try again.",
        ),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="What it is" required error={errors.name}>
          <Input
            value={draft.name}
            maxLength={LIMITS.name}
            placeholder="Excavator 20t"
            onChange={(event) => update("name", event.target.value)}
          />
        </Field>
        <Field label="Where it is" required error={errors.locationId}>
          <Select
            value={draft.locationId}
            onChange={(event) => update("locationId", event.target.value)}
          >
            <option value="" disabled>
              Choose a site or the yard
            </option>
            <LocationOptions locations={locations} />
          </Select>
        </Field>

        <div className="flex flex-col gap-1.5">
          <span id="ownership" className="text-md font-medium">
            Ownership
          </span>
          <Segmented
            aria-labelledby="ownership"
            value={draft.ownership}
            onValueChange={(value) => update("ownership", value as EquipmentDraft["ownership"])}
          >
            <SegmentedItem value="owned">Owned</SegmentedItem>
            <SegmentedItem value="hired">On hire</SegmentedItem>
          </Segmented>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {hired && (
            <Field label="Hired from" required error={errors.hiredFromId}>
              <Select
                value={draft.hiredFromId}
                onChange={(event) => update("hiredFromId", event.target.value)}
              >
                <option value="" disabled>
                  Choose a plant-hire supplier
                </option>
                {hirers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field
            label={hired ? "Hire rate a day" : "Internal rate a day"}
            required={hired}
            error={errors.dayRate}
            hint={hired ? undefined : "What a site is charged for it. Optional."}
          >
            <MoneyInput value={draft.dayRate} onValueChange={(value) => update("dayRate", value)} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Meter">
            <Select
              value={draft.meterUnit}
              onChange={(event) => update("meterUnit", event.target.value as "" | MeterUnit)}
            >
              {Object.entries(METER_UNIT).map(([value, unit]) => (
                <option key={value} value={value}>
                  {unit.label}
                </option>
              ))}
              <option value="">No meter</option>
            </Select>
          </Field>
          {draft.meterUnit && (
            <Field label="Reads now" required error={errors.meterReading}>
              <NumberInput
                value={draft.meterReading}
                onValueChange={(value) => update("meterReading", value)}
                suffix={METER_UNIT[draft.meterUnit].short}
              />
            </Field>
          )}
        </div>

        <Field label="Operator" hint="A name, or a crew. Leave blank if nobody's assigned.">
          <Input
            value={draft.operator}
            maxLength={LIMITS.operator}
            onChange={(event) => update("operator", event.target.value)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Next service" error={errors.serviceDescription}>
            <Input
              value={draft.serviceDescription}
              maxLength={LIMITS.service}
              placeholder="250-hour service"
              onChange={(event) => update("serviceDescription", event.target.value)}
            />
          </Field>
          <Field label="Due on" error={errors.serviceDueOn}>
            <Input
              type="date"
              min={today}
              value={draft.serviceDueOn}
              onChange={(event) => update("serviceDueOn", event.target.value)}
            />
          </Field>
        </div>

        <Field label="Note" hint={`${draft.note.length} of ${LIMITS.note} characters`}>
          <Textarea
            value={draft.note}
            maxLength={LIMITS.note}
            placeholder="What it's doing, anything to know about it"
            onChange={(event) => update("note", event.target.value)}
          />
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="The equipment wasn't added">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={create.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Add equipment
        </Button>
      </SheetFooter>
    </form>
  );
}
