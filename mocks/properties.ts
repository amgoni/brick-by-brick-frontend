import type { Development, Ref, UnitStatus } from "@/lib/api/types";
import { HttpError } from "./router";
import type { Db, DevelopmentRecord, UnitRecord } from "./seed";
import { lagosDay } from "./time";

/** How long a reservation holds a unit before it lapses. */
export const RESERVATION_DAYS = 14;

/**
 * A reservation that ran out without a sale puts the unit back on the market.
 * Done on every read and write, so nothing ever shows one that has lapsed.
 */
export function lapseReservations(db: Db, today: string) {
  for (const unit of db.units) {
    if (unit.status === "reserved" && unit.reservation && unit.reservation.until < today) {
      unit.status = "available";
      unit.client = null;
      unit.agent = null;
      unit.reservation = null;
    }
  }
}

/**
 * Holds an available unit for a client, against a fee, for 14 days. A 409
 * for any other unit: two agents can't promise the same one. Shared by
 * Properties and the sales pipeline.
 */
export function reserve(unit: UnitRecord, client: Ref, fee: number, agent: Ref, now: Date) {
  if (unit.status !== "available") {
    throw new HttpError(409, "not_available", `${unit.code} isn't available: it's ${unit.status}.`);
  }
  unit.status = "reserved";
  unit.client = client;
  unit.agent = agent;
  unit.reservation = { until: lagosDay(now, RESERVATION_DAYS), fee: Math.round(fee * 100) / 100 };
}

/*
 * How the server presents developments: their counts and sold value are
 * worked out from the units, so selling one changes every total at once
 * (the stacking plan, the tabs, the dashboard's sales card).
 */

export function unitCounts(units: UnitRecord[]): Record<UnitStatus, number> {
  const counts: Record<UnitStatus, number> = { sold: 0, reserved: 0, leased: 0, available: 0 };
  for (const unit of units) counts[unit.status] += 1;
  return counts;
}

export function toDevelopment(db: Db, development: DevelopmentRecord): Development {
  const units = db.units.filter((unit) => unit.developmentId === development.id);
  const soldValue =
    Math.round(units.reduce((sum, unit) => sum + (unit.sale?.price ?? 0) * 100, 0)) / 100;
  return { ...development, units: unitCounts(units), soldValue };
}
