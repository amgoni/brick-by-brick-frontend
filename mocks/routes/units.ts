import type { UnitOfMeasure, UnitRef } from "@/lib/api/types";
import { created, HttpError, invalid, isRecord, requiredText, type Router } from "../router";
import type { Db, UnitRecord } from "../seed";
import { audit } from "./settings";

/*
 * The units the company counts and measures in. Stock items and invoice
 * lines refer to one by id. In the database that's a foreign key, which is
 * why a unit in use can't be deleted: the rows pointing at it would break.
 */

/** Stock items and invoice lines that name the unit. */
function usesOf(db: Db, id: string): number {
  const items = db.stockItems.filter((item) => item.unit.id === id).length;
  const lines = db.invoices.reduce(
    (count, invoice) => count + invoice.lines.filter((line) => line.unitId === id).length,
    0,
  );
  return items + lines;
}

function toUnit(db: Db, unit: UnitRecord): UnitOfMeasure {
  return { ...unit, inUse: usesOf(db, unit.id) };
}

function findUnit(db: Db, id: string | undefined): UnitRecord {
  const unit = db.unitsOfMeasure.find((entry) => entry.id === id);
  if (!unit) throw new HttpError(404, "not_found", "There's no unit with that id.");
  return unit;
}

/** Reads a unit's fields; a symbol another unit has is a 409. */
function readUnit(db: Db, body: unknown, id: string | null) {
  if (!isRecord(body)) invalid("Send the unit as a JSON object.");
  const name = requiredText(body.name, "the unit's name", 40);
  const symbol = requiredText(body.symbol, "what follows a quantity, like bags or m²", 12);
  if (typeof body.wholeNumbers !== "boolean") {
    invalid("Say whether it only comes in whole numbers.");
  }
  const taken = db.unitsOfMeasure.find(
    (entry) => entry.id !== id && entry.symbol.toLowerCase() === symbol.toLowerCase(),
  );
  if (taken) throw new HttpError(409, "symbol_taken", `${taken.name} already uses "${symbol}".`);
  return { name, symbol, wholeNumbers: body.wholeNumbers };
}

/**
 * Records mention a unit as { id, symbol, wholeNumbers }. In the database a
 * join reads the current unit; the mock keeps copies, so it updates them.
 */
function refreshRefs(db: Db, unit: UnitRecord) {
  const fresh: UnitRef = { id: unit.id, symbol: unit.symbol, wholeNumbers: unit.wholeNumbers };
  const items = [
    ...db.stockItems,
    ...db.materialRequests.map((request) => request.item),
    ...db.purchaseOrders.flatMap((order) => order.lines.map((line) => line.item)),
    ...db.stockMovements.map((movement) => movement.item),
  ];
  for (const item of items) if (item.unit.id === unit.id) item.unit = fresh;
}

export function registerUnitRoutes(router: Router) {
  router.get("/units-of-measure", ({ db }) =>
    [...db.unitsOfMeasure]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((unit) => toUnit(db, unit)),
  );

  router.post("/units-of-measure", ({ db, body, now }) => {
    const fields = readUnit(db, body, null);
    db.sequences.unit += 1;
    const unit: UnitRecord = { id: `uom_${db.sequences.unit}`, ...fields };
    db.unitsOfMeasure.push(unit);
    audit(db, now, `added the unit ${unit.name} (${unit.symbol})`, null);
    return created(toUnit(db, unit), `/units-of-measure/${unit.id}`);
  });

  /*
   * A unit changed. Stock shows the new symbol at once; invoices already
   * saved keep the one they were written with.
   */
  router.put("/units-of-measure/:id", ({ db, params, body, now }) => {
    const unit = findUnit(db, params.id);
    const fields = readUnit(db, body, unit.id);
    const before = `${unit.name} (${unit.symbol})`;
    Object.assign(unit, fields);
    refreshRefs(db, unit);
    audit(db, now, `changed the unit ${before} to ${unit.name} (${unit.symbol})`, null);
    return toUnit(db, unit);
  });

  router.delete("/units-of-measure/:id", ({ db, params, now }) => {
    const unit = findUnit(db, params.id);
    const uses = usesOf(db, unit.id);
    if (uses > 0) {
      throw new HttpError(
        409,
        "in_use",
        `${unit.name} is used by ${uses} stock ${uses === 1 ? "item or invoice line" : "items and invoice lines"}, so it can't be deleted.`,
      );
    }
    db.unitsOfMeasure = db.unitsOfMeasure.filter((entry) => entry !== unit);
    audit(db, now, `deleted the unit ${unit.name} (${unit.symbol})`, null);
  });
}
