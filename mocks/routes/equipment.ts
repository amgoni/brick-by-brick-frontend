import type { EquipmentLocation, MaintenanceEntry, MeterUnit } from "@/lib/api/types";
import { equipmentLocations, toEquipment, toEquipmentDetail, workingStatus } from "../equipment";
import { me } from "../purchasing";
import {
  created,
  HttpError,
  invalid,
  isAmount,
  isISODate,
  isRecord,
  optionalText,
  requiredText,
  type Router,
} from "../router";
import type { Db, EquipmentRecord } from "../seed";
import { lagosDay } from "../time";

const METER_UNITS = ["hours", "km"] as const satisfies readonly MeterUnit[];
const OFF_HIRE = new Set<EquipmentRecord["status"]>(["maintenance", "out_of_service"]);

/** How far back a day's use can be logged. */
const USAGE_WINDOW_DAYS = 30;

const kobo = (amount: number) => Math.round(amount * 100) / 100;

function findEquipment(db: Db, id: string | undefined): EquipmentRecord {
  const item = db.equipment.find((entry) => entry.id === id);
  if (!item) throw new HttpError(404, "not_found", "There's no equipment with that id.");
  return item;
}

function findLocation(db: Db, id: unknown): EquipmentLocation {
  return (
    equipmentLocations(db).find((location) => location.id === id) ??
    invalid("Choose a site or the yard from the list.")
  );
}

/** A service to book: a day from today on, and what it is. */
function readService(body: unknown, today: string) {
  if (!isRecord(body)) invalid("Send the service as a JSON object.");
  if (!isISODate(body.dueOn) || body.dueOn < today) invalid("Book the service for today or later.");
  return {
    dueOn: body.dueOn,
    description: requiredText(body.description, "what the service is", 80),
  };
}

/**
 * Reads and checks a new machine. The form checks the same first; the server
 * can't rely on that, so it checks again.
 */
function readEquipment(db: Db, body: unknown, today: string) {
  if (!isRecord(body)) invalid("Send the equipment as a JSON object.");
  const name = requiredText(body.name, "the equipment's name", 80);
  const location = findLocation(db, body.locationId);

  let hiredFrom = null;
  if (body.hiredFromId !== undefined) {
    const supplier = db.suppliers.find(
      (entry) => entry.id === body.hiredFromId && entry.category === "Plant hire",
    );
    if (!supplier) invalid("Choose who it's hired from: a plant-hire supplier.");
    if (supplier.status === "blocked") invalid(`${supplier.name} is blocked.`);
    hiredFrom = { id: supplier.id, name: supplier.name };
  }

  let dayRate = null;
  if (body.dayRate !== undefined) {
    if (!isAmount(body.dayRate) || body.dayRate <= 0) invalid("Enter the day rate in naira.");
    dayRate = kobo(body.dayRate);
  } else if (hiredFrom) invalid("Enter the hire rate a day.");

  let meter = null;
  if (body.meter !== undefined) {
    if (
      !isRecord(body.meter) ||
      !METER_UNITS.includes(body.meter.unit as MeterUnit) ||
      !isAmount(body.meter.reading) ||
      body.meter.reading < 0
    ) {
      invalid("Enter the meter reading, in hours or kilometres.");
    }
    meter = { reading: Math.round(body.meter.reading), unit: body.meter.unit as MeterUnit };
  }

  const nextService = body.nextService === undefined ? null : readService(body.nextService, today);

  return {
    name,
    location,
    hiredFrom,
    dayRate,
    meter,
    operator: optionalText(body.operator, "The operator", 80),
    nextService: nextService && { ...nextService, dueAtReading: null },
    note: optionalText(body.note, "The note", 300),
  };
}

/** Logs an entry in a machine's maintenance history, keeping it newest first. */
function logMaintenance(db: Db, item: EquipmentRecord, entry: Omit<MaintenanceEntry, "id">) {
  db.sequences.maintenance += 1;
  item.maintenance.push({
    id: `mnt_${String(db.sequences.maintenance).padStart(3, "0")}`,
    ...entry,
  });
  item.maintenance.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export function registerEquipmentRoutes(router: Router) {
  // Tens of machines, not thousands: the register comes whole, by code.
  router.get("/equipment", ({ db, now }) =>
    [...db.equipment]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((item) => toEquipment(item, now)),
  );

  // Before /equipment/:id, which would otherwise take "locations" for an id.
  router.get("/equipment/locations", ({ db }) => equipmentLocations(db));

  router.get("/equipment/:id", ({ db, params, now }) =>
    toEquipmentDetail(findEquipment(db, params.id), now),
  );

  /*
   * A new machine gets the next code (EQ-015), and its status from where it
   * is: on a site it's in use, at the yard it's available.
   */
  router.post("/equipment", ({ db, body, now }) => {
    const fields = readEquipment(db, body, lagosDay(now));
    db.sequences.equipment += 1;
    const number = String(db.sequences.equipment).padStart(3, "0");
    const item: EquipmentRecord = {
      id: `eqp_${number}`,
      code: `EQ-${number}`,
      ...fields,
      status: workingStatus(fields.location),
      repair: null,
      usage: [],
      maintenance: [],
    };
    db.equipment.push(item);
    return created(toEquipmentDetail(item, now), `/equipment/${item.id}`);
  });

  router.put("/equipment/:id/next-service", ({ db, params, body, now }) => {
    const item = findEquipment(db, params.id);
    const service = readService(body, lagosDay(now));
    let dueAtReading = null;
    if (isRecord(body) && body.dueAtReading !== undefined) {
      if (item.meter?.unit !== "hours") invalid(`${item.code} has no hours meter.`);
      if (!isAmount(body.dueAtReading) || body.dueAtReading <= item.meter.reading) {
        invalid(`The meter is already at ${item.meter.reading} hours: pick a later reading.`);
      }
      dueAtReading = Math.round(body.dueAtReading);
    }
    item.nextService = { ...service, dueAtReading };
    return toEquipmentDetail(item, now);
  });

  /*
   * Moving is for a machine that works. One off hire for repair has to have
   * the repair logged first, which says it's fit to go.
   */
  router.post("/equipment/:id/move", ({ db, params, body, now }) => {
    const item = findEquipment(db, params.id);
    if (!isRecord(body)) invalid("Send the move as a JSON object.");
    if (OFF_HIRE.has(item.status)) {
      throw new HttpError(
        409,
        "off_hire",
        `${item.code} is off hire for repair. Log the repair before moving it.`,
      );
    }
    const location = findLocation(db, body.locationId);
    if (location.id === item.location.id) {
      throw new HttpError(409, "same_location", `${item.code} is already at ${location.name}.`);
    }
    item.location = location;
    item.status = workingStatus(location);
    item.operator = optionalText(body.operator, "The operator", 80);
    return toEquipmentDetail(item, now);
  });

  /*
   * A day's hours and diesel. Logging the same day again adds to it (a
   * second shift, a second fill), up to 24 hours. Hours run the hours meter on.
   */
  router.post("/equipment/:id/usage", ({ db, params, body, now }) => {
    const item = findEquipment(db, params.id);
    if (!item.meter) {
      throw new HttpError(409, "no_meter", `${item.code} has no meter to log hours against.`);
    }
    if (!isRecord(body)) invalid("Send the usage as a JSON object.");
    const today = lagosDay(now);
    if (!isISODate(body.date) || body.date > today) invalid("Log a day up to today.");
    if (body.date < lagosDay(now, -USAGE_WINDOW_DAYS)) {
      invalid(`Log a day in the last ${USAGE_WINDOW_DAYS} days.`);
    }
    if (!isAmount(body.hours) || body.hours < 0 || body.hours > 24) {
      invalid("Enter the hours it worked, up to 24.");
    }
    const litres = body.litres === undefined ? 0 : body.litres;
    if (!isAmount(litres) || litres < 0 || litres > 5_000) invalid("Enter the diesel in litres.");
    const hours = Math.round(body.hours * 10) / 10;
    if (hours === 0 && litres === 0) invalid("Enter the hours it worked or the diesel put in.");

    let day = item.usage.find((entry) => entry.date === body.date);
    if (!day) {
      day = { date: body.date, hours: 0, litres: 0 };
      item.usage.push(day);
    }
    if (day.hours + hours > 24) {
      invalid(`${day.hours} hours are already logged that day; a day has 24.`);
    }
    day.hours = Math.round((day.hours + hours) * 10) / 10;
    day.litres = Math.round(day.litres + litres);
    if (item.meter.unit === "hours") {
      item.meter.reading = Math.round((item.meter.reading + hours) * 10) / 10;
    }
    return toEquipmentDetail(item, now);
  });

  /*
   * A service, a repair or a breakdown, in the machine's log. Each moves the
   * machine on: a service books the next (or clears it), a repair can put it
   * back to work, and a breakdown takes it off hire. Who reported a
   * breakdown is whoever's signed in; the server knows.
   */
  router.post("/equipment/:id/maintenance", ({ db, params, body, now }) => {
    const item = findEquipment(db, params.id);
    if (!isRecord(body)) invalid("Send the entry as a JSON object.");
    const today = lagosDay(now);
    if (!isISODate(body.date) || body.date > today) invalid("Enter a date up to today.");
    const description = requiredText(body.description, "what was done", 120);

    const cost = () => {
      if (body.cost === undefined) return null;
      if (!isAmount(body.cost) || body.cost < 0) invalid("Enter the cost in naira.");
      return kobo(body.cost);
    };
    const by = () => optionalText(body.by, "Who did it", 80);

    switch (body.kind) {
      case "service": {
        const next = body.nextService === undefined ? null : readService(body.nextService, today);
        logMaintenance(db, item, {
          date: body.date,
          kind: "service",
          description,
          by: by(),
          cost: cost(),
        });
        item.nextService = next && { ...next, dueAtReading: null };
        break;
      }
      case "repair": {
        if (typeof body.backInService !== "boolean") invalid("Say whether it's fit to work.");
        logMaintenance(db, item, {
          date: body.date,
          kind: "repair",
          description,
          by: by(),
          cost: cost(),
        });
        if (body.backInService && OFF_HIRE.has(item.status)) {
          item.status = workingStatus(item.location);
          item.repair = null;
        }
        break;
      }
      case "breakdown": {
        if (body.status !== "maintenance" && body.status !== "out_of_service") {
          invalid("Say whether it's in for repair or out of service.");
        }
        let backOn = null;
        if (body.backOn !== undefined) {
          if (!isISODate(body.backOn) || body.backOn < today) invalid("It's back today or later.");
          backOn = body.backOn;
        }
        logMaintenance(db, item, {
          date: body.date,
          kind: "breakdown",
          description,
          by: me(db).name,
          cost: null,
        });
        item.status = body.status;
        item.repair = { reason: description, backOn };
        break;
      }
      default:
        invalid("Say whether it was a service, a repair or a breakdown.");
    }
    return created(toEquipmentDetail(item, now), `/equipment/${item.id}`);
  });
}
