import type {
  Equipment,
  EquipmentDetail,
  EquipmentLocation,
  EquipmentStatus,
} from "@/lib/api/types";
import type { Db, EquipmentRecord } from "./seed";
import { lagosDay } from "./time";

/*
 * How the server presents a machine. Shared by the equipment routes and the
 * dashboard, so "service due" means the same in both.
 */

/** A service this close (in days) is due. */
const SERVICE_DUE_DAYS = 3;
/** About two days' work: a machine this close to its service hours is due. */
const SERVICE_DUE_HOURS = 16;

export function isServiceDue(item: EquipmentRecord, now: Date): boolean {
  const next = item.nextService;
  if (!next) return false;
  if (next.dueOn <= lagosDay(now, SERVICE_DUE_DAYS)) return true;
  return (
    next.dueAtReading !== null &&
    item.meter?.unit === "hours" &&
    item.meter.reading >= next.dueAtReading - SERVICE_DUE_HOURS
  );
}

/** Where a working machine's status follows from: on a site it's in use; at the yard, available. */
export const workingStatus = (location: EquipmentLocation): EquipmentStatus =>
  location.kind === "project" ? "in_use" : "available";

/**
 * The places a machine can go: the yard, and every project that isn't
 * finished (one in planning can have plant reserved for it).
 */
export function equipmentLocations(db: Db): EquipmentLocation[] {
  return [
    ...db.locations
      .filter((location) => location.kind === "yard")
      .map((location) => ({ kind: "store" as const, id: location.id, name: location.name })),
    ...db.projects
      .filter((project) => project.status !== "completed")
      .map((project) => ({ kind: "project" as const, id: project.id, name: project.name })),
  ];
}

export function toEquipment(item: EquipmentRecord, now: Date): Equipment {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    status: item.status,
    location: item.location,
    hiredFrom: item.hiredFrom,
    nextService: item.nextService,
    serviceDue: isServiceDue(item, now),
    repair: item.repair,
  };
}

export function toEquipmentDetail(item: EquipmentRecord, now: Date): EquipmentDetail {
  const usage = Array.from({ length: 14 }, (_, index) => {
    const date = lagosDay(now, index - 13);
    const logged = item.usage.find((entry) => entry.date === date);
    return { date, hours: logged?.hours ?? 0, litres: logged?.litres ?? 0 };
  });
  return {
    ...toEquipment(item, now),
    note: item.note,
    operator: item.operator,
    dayRate: item.dayRate,
    meter: item.meter,
    usage,
    maintenance: item.maintenance,
  };
}
