import type { Ref } from "@/lib/api/types";
import { lapseReservations, reserve, toDevelopment } from "../properties";
import { me } from "../purchasing";
import { HttpError, invalid, isAmount, isRecord, type Router } from "../router";
import type { Db, UnitRecord } from "../seed";
import { lagosDay } from "../time";

const MAX_INSTALMENTS = 24;

const kobo = (amount: number) => Math.round(amount * 100) / 100;

function findUnit(db: Db, id: string | undefined): UnitRecord {
  const unit = db.units.find((entry) => entry.id === id);
  if (!unit) throw new HttpError(404, "not_found", "There's no unit with that id.");
  return unit;
}

function readClient(db: Db, id: unknown): Ref {
  const client = db.clients.find((entry) => entry.id === id) ?? invalid("Choose the buyer.");
  return { id: client.id, name: client.name };
}

/** The agent named, or whoever's signed in. */
function readAgent(db: Db, id: unknown): Ref {
  if (id === undefined) return me(db);
  const person = db.people.find((entry) => entry.id === id) ?? invalid("Choose the agent.");
  return { id: person.id, name: person.name };
}

export function registerPropertyRoutes(router: Router) {
  router.get("/developments", ({ db, now }) => {
    lapseReservations(db, lagosDay(now));
    return db.developments.map((development) => toDevelopment(db, development));
  });

  // A development has tens of units, so they come whole, in stacking-plan order.
  router.get("/developments/:id/units", ({ db, params, now }) => {
    lapseReservations(db, lagosDay(now));
    if (!db.developments.some((entry) => entry.id === params.id)) {
      throw new HttpError(404, "not_found", "There's no development with that id.");
    }
    return db.units.filter((unit) => unit.developmentId === params.id);
  });

  /*
   * Holding a unit for a buyer, against a fee, for 14 days. Only an available
   * unit can be reserved (409 otherwise): two agents can't promise the same one.
   */
  router.post("/units/:id/reserve", ({ db, params, body, now }) => {
    const today = lagosDay(now);
    lapseReservations(db, today);
    const unit = findUnit(db, params.id);
    if (!isRecord(body)) invalid("Send the reservation as a JSON object.");
    const client = readClient(db, body.clientId);
    if (!isAmount(body.fee) || body.fee < 0) invalid("Enter the reservation fee received.");
    reserve(unit, client, body.fee, readAgent(db, body.agentId), now);
    return unit;
  });

  router.post("/units/:id/release", ({ db, params, now }) => {
    lapseReservations(db, lagosDay(now));
    const unit = findUnit(db, params.id);
    if (unit.status !== "reserved") {
      throw new HttpError(409, "not_reserved", `${unit.code} isn't reserved.`);
    }
    unit.status = "available";
    unit.client = null;
    unit.agent = null;
    unit.reservation = null;
    return unit;
  });

  /*
   * A sale: of an available unit, or of a reserved one to whoever reserved it
   * (its fee counts towards the price). The server records the day and the
   * payment plan; instalments are invoiced from Invoices.
   */
  router.post("/units/:id/sell", ({ db, params, body, now }) => {
    const today = lagosDay(now);
    lapseReservations(db, today);
    const unit = findUnit(db, params.id);
    if (!isRecord(body)) invalid("Send the sale as a JSON object.");
    if (unit.status === "sold" || unit.status === "leased") {
      throw new HttpError(409, "not_available", `${unit.code} is already ${unit.status}.`);
    }
    const client = readClient(db, body.clientId);
    if (unit.status === "reserved" && unit.client && unit.client.id !== client.id) {
      throw new HttpError(
        409,
        "reserved_for_another",
        `${unit.code} is reserved for ${unit.client.name} until it lapses or is released.`,
      );
    }
    if (!isAmount(body.price) || body.price <= 0) invalid("Enter the agreed price.");
    const instalments = body.instalments;
    if (
      typeof instalments !== "number" ||
      !Number.isInteger(instalments) ||
      instalments < 1 ||
      instalments > MAX_INSTALMENTS
    ) {
      invalid(`Choose from 1 to ${MAX_INSTALMENTS} instalments.`);
    }
    const price = kobo(body.price);
    const paid = Math.min(price, unit.reservation?.fee ?? 0);
    unit.status = "sold";
    unit.client = client;
    unit.agent = readAgent(db, body.agentId ?? unit.agent?.id);
    unit.sale = { price, instalments, paid, soldOn: today };
    unit.reservation = null;
    return unit;
  });
}
