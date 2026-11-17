import type {
  EquipmentDetail,
  EquipmentInput,
  MaintenanceInput,
  MaintenanceKind,
  MeterUnit,
  MoveEquipmentInput,
  ServiceInput,
  UsageInput,
} from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { parseNumber } from "@/lib/utils";

/*
 * The equipment forms' rules: each draft holds text as typed, is checked on
 * every submit, and turns into a request body. The server checks the same
 * again (mocks/routes/equipment.ts) and has the last word.
 */

export const LIMITS = {
  name: 80,
  operator: 80,
  note: 300,
  service: 80,
  description: 120,
  by: 80,
} as const;

/**
 * The supplier category plant is hired from. The server holds the same line;
 * if categories become editable in Settings, this becomes a flag on one.
 */
export const PLANT_HIRE = "Plant hire";

/** How far back a day's use can be logged. The server holds the same line. */
export const USAGE_WINDOW_DAYS = 30;

export const hasErrors = (errors: object) => Object.values(errors).some(Boolean);

type Errors<T> = Partial<Record<keyof T, string>>;

/** Blank is left out of the body, never sent as "". */
const optional = (value: string) => value.trim() || undefined;

// ---------------------------------------------------------------------------
// A new machine
// ---------------------------------------------------------------------------

export interface EquipmentDraft {
  name: string;
  locationId: string;
  ownership: "owned" | "hired";
  hiredFromId: string;
  dayRate: string;
  /** "" when it has no meter (a scaffold set, a survey kit). */
  meterUnit: "" | MeterUnit;
  meterReading: string;
  operator: string;
  serviceDueOn: string;
  serviceDescription: string;
  note: string;
}

export type EquipmentErrors = Errors<EquipmentDraft>;

export const EMPTY_EQUIPMENT: EquipmentDraft = {
  name: "",
  locationId: "",
  ownership: "owned",
  hiredFromId: "",
  dayRate: "",
  meterUnit: "hours",
  meterReading: "",
  operator: "",
  serviceDueOn: "",
  serviceDescription: "",
  note: "",
};

export function validateEquipment(draft: EquipmentDraft, { today }: { today: string }) {
  const errors: EquipmentErrors = {};
  if (!draft.name.trim()) errors.name = "Enter what it is, like Excavator 20t.";
  if (!draft.locationId) errors.locationId = "Choose where it is.";

  const rate = parseNumber(draft.dayRate);
  if (draft.ownership === "hired") {
    if (!draft.hiredFromId) errors.hiredFromId = "Choose who it's hired from.";
    if (!rate) errors.dayRate = "Enter the hire rate a day.";
  } else if (draft.dayRate && !rate) {
    errors.dayRate = "Enter a rate above zero, or leave it blank.";
  }

  if (draft.meterUnit && parseNumber(draft.meterReading) === null) {
    errors.meterReading = "Enter what the meter reads now.";
  }

  const service = serviceErrors(draft.serviceDueOn, draft.serviceDescription, today);
  if (service.dueOn) errors.serviceDueOn = service.dueOn;
  if (service.description) errors.serviceDescription = service.description;
  return errors;
}

/** A service is booked with both a day and what it is, or not at all. */
function serviceErrors(dueOn: string, description: string, today: string) {
  const errors: { dueOn?: string; description?: string } = {};
  if (!dueOn && !description.trim()) return errors;
  if (!dueOn) errors.dueOn = "Pick the day it's due.";
  else if (dueOn < today) errors.dueOn = "Pick today or a later day.";
  if (!description.trim()) errors.description = "Say what the service is.";
  return errors;
}

export function toEquipmentInput(draft: EquipmentDraft): EquipmentInput {
  const rate = parseNumber(draft.dayRate);
  const hired = draft.ownership === "hired";
  const operator = optional(draft.operator);
  const note = optional(draft.note);
  return {
    name: draft.name.trim(),
    locationId: draft.locationId,
    ...(hired && { hiredFromId: draft.hiredFromId }),
    ...(rate !== null && rate > 0 && { dayRate: rate }),
    ...(draft.meterUnit && {
      meter: { unit: draft.meterUnit, reading: parseNumber(draft.meterReading) ?? 0 },
    }),
    ...(operator && { operator }),
    ...(draft.serviceDueOn && {
      nextService: { dueOn: draft.serviceDueOn, description: draft.serviceDescription.trim() },
    }),
    ...(note && { note }),
  };
}

// ---------------------------------------------------------------------------
// Booking a service
// ---------------------------------------------------------------------------

export interface ServiceDraft {
  dueOn: string;
  description: string;
  /** On an hours meter only: due at this reading as well. */
  dueAtReading: string;
}

export function validateService(
  draft: ServiceDraft,
  { today, item }: { today: string; item: EquipmentDetail },
) {
  const errors: Errors<ServiceDraft> = {};
  if (!draft.dueOn) errors.dueOn = "Pick the day it's due.";
  else if (draft.dueOn < today) errors.dueOn = "Pick today or a later day.";
  if (!draft.description.trim()) errors.description = "Say what the service is.";
  const reading = parseNumber(draft.dueAtReading);
  if (draft.dueAtReading && item.meter && (reading === null || reading <= item.meter.reading)) {
    errors.dueAtReading = `The meter's at ${formatNumber(item.meter.reading)} hours: pick a later reading.`;
  }
  return errors;
}

export function toServiceInput(draft: ServiceDraft): ServiceInput {
  const reading = parseNumber(draft.dueAtReading);
  return {
    dueOn: draft.dueOn,
    description: draft.description.trim(),
    ...(reading !== null && { dueAtReading: reading }),
  };
}

// ---------------------------------------------------------------------------
// Moving it
// ---------------------------------------------------------------------------

export interface MoveDraft {
  locationId: string;
  operator: string;
}

export function validateMove(draft: MoveDraft, { item }: { item: EquipmentDetail }) {
  const errors: Errors<MoveDraft> = {};
  if (!draft.locationId) errors.locationId = "Choose where it's going.";
  else if (draft.locationId === item.location.id) {
    errors.locationId = `It's already at ${item.location.name}.`;
  }
  return errors;
}

export function toMoveInput(draft: MoveDraft): MoveEquipmentInput {
  const operator = optional(draft.operator);
  return { locationId: draft.locationId, ...(operator && { operator }) };
}

// ---------------------------------------------------------------------------
// A day's hours and diesel
// ---------------------------------------------------------------------------

export interface UsageDraft {
  date: string;
  hours: string;
  litres: string;
}

export function validateUsage(
  draft: UsageDraft,
  { today, earliest }: { today: string; earliest: string },
) {
  const errors: Errors<UsageDraft> = {};
  if (!draft.date) errors.date = "Pick the day.";
  else if (draft.date > today) errors.date = "Pick today or an earlier day.";
  else if (draft.date < earliest) errors.date = `Pick a day in the last ${USAGE_WINDOW_DAYS} days.`;
  const hours = parseNumber(draft.hours);
  const litres = parseNumber(draft.litres);
  if (hours !== null && hours > 24) errors.hours = "A day has 24 hours.";
  else if (!hours && !litres)
    errors.hours = "Enter the hours it worked, the diesel put in, or both.";
  return errors;
}

export function toUsageInput(draft: UsageDraft): UsageInput {
  const litres = parseNumber(draft.litres);
  return {
    date: draft.date,
    hours: parseNumber(draft.hours) ?? 0,
    ...(litres !== null && litres > 0 && { litres }),
  };
}

// ---------------------------------------------------------------------------
// A service, a repair or a breakdown
// ---------------------------------------------------------------------------

export interface MaintenanceDraft {
  equipmentId: string;
  kind: "" | MaintenanceKind;
  date: string;
  description: string;
  by: string;
  cost: string;
  /** A service: the next one, if it's being booked now. */
  nextDueOn: string;
  nextDescription: string;
  /** A repair: whether it's fit to work again. */
  backInService: boolean;
  /** A breakdown: how bad. */
  breakdownStatus: "maintenance" | "out_of_service";
  backOn: string;
}

export type MaintenanceErrors = Errors<MaintenanceDraft>;

export const emptyMaintenance = (equipmentId: string, today: string): MaintenanceDraft => ({
  equipmentId,
  kind: "",
  date: today,
  description: "",
  by: "",
  cost: "",
  nextDueOn: "",
  nextDescription: "",
  backInService: true,
  breakdownStatus: "maintenance",
  backOn: "",
});

export function validateMaintenance(draft: MaintenanceDraft, { today }: { today: string }) {
  const errors: MaintenanceErrors = {};
  if (!draft.equipmentId) errors.equipmentId = "Choose the equipment.";
  if (!draft.kind) errors.kind = "Choose what happened.";
  if (!draft.date) errors.date = "Pick the day.";
  else if (draft.date > today) errors.date = "Pick today or an earlier day.";
  if (!draft.description.trim()) {
    errors.description = draft.kind === "breakdown" ? "Say what went wrong." : "Say what was done.";
  }
  if (draft.kind === "service") {
    const next = serviceErrors(draft.nextDueOn, draft.nextDescription, today);
    if (next.dueOn) errors.nextDueOn = next.dueOn;
    if (next.description) errors.nextDescription = next.description;
  }
  if (draft.kind === "breakdown" && draft.backOn && draft.backOn < today) {
    errors.backOn = "Pick today or a later day.";
  }
  return errors;
}

/** The body for a draft that passed `validateMaintenance`, so `kind` is set. */
export function toMaintenanceInput(draft: MaintenanceDraft): MaintenanceInput {
  const description = draft.description.trim();
  const by = optional(draft.by);
  const cost = parseNumber(draft.cost);
  const work = {
    date: draft.date,
    description,
    ...(by && { by }),
    ...(cost !== null && { cost }),
  };
  switch (draft.kind) {
    case "breakdown":
      return {
        kind: "breakdown",
        date: draft.date,
        description,
        status: draft.breakdownStatus,
        ...(draft.backOn && draft.breakdownStatus === "maintenance" && { backOn: draft.backOn }),
      };
    case "repair":
      return { kind: "repair", ...work, backInService: draft.backInService };
    default:
      return {
        kind: "service",
        ...work,
        ...(draft.nextDueOn && {
          nextService: { dueOn: draft.nextDueOn, description: draft.nextDescription.trim() },
        }),
      };
  }
}
