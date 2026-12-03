import type {
  MaterialRequest,
  PurchaseOrder,
  PurchaseOrderLine,
  Ref,
  StockItem,
  StockLevel,
  StockMovement,
} from "@/lib/api/types";
import { me, raiseOrder } from "../purchasing";
import {
  created,
  HttpError,
  intParam,
  invalid,
  isAmount,
  isISODate,
  isRecord,
  optionalText,
  requiredText,
  type Router,
} from "../router";
import type { Db, StockLevelRecord } from "../seed";
import { lagosDay } from "../time";

/** A stock level with its catalogue item in full, so a row needs no second request. */
function toStockLevel(db: Db, level: StockLevelRecord): StockLevel {
  return {
    id: level.id,
    item: db.stockItems.find((entry) => entry.id === level.itemId)!,
    location: level.location,
    quantity: level.quantity,
    reorderLevel: level.reorderLevel,
  };
}

/**
 * Reads and checks the body of a new purchase order. The browser checks the
 * same things before it sends anything, but the server can't rely on that:
 * any program can send a request. The first problem found comes back as a 400
 * in words a person can act on.
 */
function readOrder(db: Db, body: unknown, today: string) {
  if (!isRecord(body)) invalid("Send the order as a JSON object.");

  const supplier =
    db.suppliers.find((entry) => entry.id === body.supplierId) ?? invalid("Choose a supplier.");
  if (supplier.status === "blocked") {
    invalid(`${supplier.name} is blocked, so it can't be sent new orders.`);
  }

  const deliverTo =
    db.locations.find((entry) => entry.id === body.deliverToId) ??
    invalid("Choose where it should be delivered.");

  if (!Array.isArray(body.lines) || body.lines.length === 0) invalid("Add at least one item.");
  if (body.lines.length > 20)
    invalid("An order can have up to 20 items; split it into more orders.");
  const lines = body.lines.map((raw: unknown): PurchaseOrderLine => {
    const entry = isRecord(raw) ? raw : {};
    const item =
      db.stockItems.find((candidate) => candidate.id === entry.itemId) ??
      invalid("Choose items from the catalogue.");
    if (!isAmount(entry.quantity) || entry.quantity <= 0) {
      invalid(`Enter how many ${item.unit.symbol} of ${item.name} to order.`);
    }
    if (!isAmount(entry.unitPrice) || entry.unitPrice < 0) {
      invalid(`Enter a unit price for ${item.name}.`);
    }
    return {
      item: { id: item.id, name: item.name, unit: item.unit },
      quantity: entry.quantity,
      unitPrice: entry.unitPrice,
      received: 0,
    };
  });

  let expectedDelivery: string | null = null;
  if (body.expectedDelivery !== undefined) {
    const date = body.expectedDelivery;
    if (!isISODate(date)) invalid("Expected delivery must be a date, like 2026-10-30.");
    if (date < today) invalid("Expected delivery can't be in the past.");
    expectedDelivery = date;
  }

  let notes: string | null = null;
  if (body.notes !== undefined) {
    if (typeof body.notes !== "string") invalid("Notes must be text.");
    if (body.notes.trim().length > 500) invalid("Keep notes to 500 characters.");
    notes = body.notes.trim() || null;
  }

  // One line per item: receiving and bills are matched by item.
  const seen = new Set<string>();
  for (const line of lines) {
    if (seen.has(line.item.id))
      invalid(`${line.item.name} is on the order twice; put it on one line.`);
    seen.add(line.item.id);
  }

  return { supplier, deliverTo, lines, expectedDelivery, notes };
}

/** A quantity in a unit: more than 0, to two decimal places at most (2.35 t). */
function readQuantity(value: unknown, what: string): number {
  if (!isAmount(value) || value <= 0) invalid(`Enter how much ${what}.`);
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) {
    invalid("Quantities go to two decimal places at most.");
  }
  return value;
}

/** Whole hundredths, so 6.2 − 1.4 stays 4.8 and not 4.800000000000001. */
const hundredths = (value: number) => Math.round(value * 100) / 100;

/**
 * Moves an item's stock at one store up or down. A store that has never held
 * the item gets a stock level for it, with no reorder level set yet.
 */
function adjustStock(db: Db, itemId: string, location: Ref, change: number) {
  let level = db.stock.find(
    (entry) => entry.itemId === itemId && entry.location.id === location.id,
  );
  if (!level) {
    level = {
      id: `stk_${String(db.stock.length + 1).padStart(2, "0")}`,
      itemId,
      location: { id: location.id, name: location.name },
      quantity: 0,
      reorderLevel: 0,
    };
    db.stock.push(level);
  }
  level.quantity = hundredths(level.quantity + change);
}

const onHand = (db: Db, itemId: string, locationId: string) =>
  db.stock.find((entry) => entry.itemId === itemId && entry.location.id === locationId)?.quantity ??
  0;

function findOrder(db: Db, id: string | undefined): PurchaseOrder {
  const order = db.purchaseOrders.find((entry) => entry.id === id);
  if (!order) throw new HttpError(404, "not_found", "There's no purchase order with that id.");
  return order;
}

/** Approve or reject: one-way moves out of "pending", hence actions and 409s (as with variation orders). */
function decideRequest(
  db: Db,
  id: string | undefined,
  status: "approved" | "rejected",
  now: Date,
): MaterialRequest {
  const request = db.materialRequests.find((entry) => entry.id === id);
  if (!request) throw new HttpError(404, "not_found", "There's no material request with that id.");
  if (request.status !== "pending") {
    throw new HttpError(
      409,
      "already_decided",
      `${request.code} has already been ${request.status}.`,
    );
  }
  request.status = status;
  request.decidedBy = me(db);
  request.decidedAt = now.toISOString();
  return request;
}

function decideOrder(
  db: Db,
  id: string | undefined,
  decision: "approve" | "reject",
  now: Date,
): PurchaseOrder {
  const order = findOrder(db, id);
  if (order.status !== "awaiting_approval") {
    throw new HttpError(
      409,
      "already_decided",
      `${order.code} isn't waiting for approval any more.`,
    );
  }
  // Approved means it goes to the supplier.
  order.status = decision === "approve" ? "ordered" : "rejected";
  order.decidedBy = me(db);
  order.decidedAt = now.toISOString();
  return order;
}

export function registerInventoryRoutes(router: Router) {
  // Stock levels, optionally at one store.
  router.get("/stock", ({ db, query }) => {
    const locationId = query.get("locationId");
    return db.stock
      .filter((level) => !locationId || level.location.id === locationId)
      .map((level) => toStockLevel(db, level));
  });

  // The catalogue, by name.
  router.get("/stock-items", ({ db }) =>
    [...db.stockItems].sort((a, b) => a.name.localeCompare(b.name)),
  );

  /*
   * Something new for the catalogue, counted in one of the company's units.
   * The server gives it a SKU if it hasn't one; a SKU that's taken is a 409.
   * It's valued at the cost entered until it's first bought.
   */
  router.post("/stock-items", ({ db, body }) => {
    if (!isRecord(body)) invalid("Send the item as a JSON object.");
    const name = requiredText(body.name, "the item's name", 80);
    if (db.stockItems.some((entry) => entry.name.toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, "already_exists", `${name} is already in the catalogue.`);
    }
    const category = requiredText(body.category, "a category", 40);
    const unit =
      db.unitsOfMeasure.find((entry) => entry.id === body.unitId) ??
      invalid("Choose the unit it's counted in.");
    if (!isAmount(body.unitCost) || body.unitCost < 0) invalid("Enter what one costs.");
    let sku = optionalText(body.sku, "The SKU", 20)?.toUpperCase() ?? null;
    if (sku && !/^[A-Z0-9][A-Z0-9-]*$/.test(sku)) {
      invalid("Use letters, numbers and dashes in the SKU, like CEM-425.");
    }
    if (sku && db.stockItems.some((entry) => entry.sku === sku)) {
      throw new HttpError(409, "sku_taken", `${sku} is already another item's SKU.`);
    }
    db.sequences.stockItem += 1;
    sku ??= `ITM-${String(db.sequences.stockItem).padStart(4, "0")}`;
    const item: StockItem = {
      id: `itm_${sku.toLowerCase().replace(/[^a-z0-9]+/g, "")}`,
      sku,
      name,
      category,
      unit: { id: unit.id, symbol: unit.symbol, wholeNumbers: unit.wholeNumbers },
      unitCost: Math.round(body.unitCost * 100) / 100,
    };
    db.stockItems.push(item);
    return created(item, `/stock-items/${item.id}`);
  });

  router.get("/locations", ({ db }) => db.locations);

  // Newest first.
  router.get("/stock-movements", ({ db, query }) => {
    const limit = intParam(query, "limit", { fallback: 50, min: 1, max: 200 });
    return [...db.stockMovements].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  });

  router.get("/purchasing/settings", ({ db }) => db.purchasing);

  // Waiting ones first, soonest needed first; then the decided ones, newest first.
  router.get("/material-requests", ({ db }) => {
    const pending = db.materialRequests
      .filter((request) => request.status === "pending")
      .sort((a, b) => a.neededBy.localeCompare(b.neededBy));
    const decided = db.materialRequests
      .filter((request) => request.status !== "pending")
      .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
    return [...pending, ...decided];
  });

  /*
   * Stock asked for for a site, waiting for the project manager. The server
   * numbers it after the last one (MR-0413).
   */
  router.post("/material-requests", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the request as a JSON object.");
    const project =
      db.projects.find((entry) => entry.id === body.projectId && entry.status !== "completed") ??
      invalid("Choose a site.");
    const item =
      db.stockItems.find((entry) => entry.id === body.itemId) ?? invalid("Choose an item.");
    const quantity = readQuantity(body.quantity, `${item.unit.symbol} of ${item.name}`);
    if (item.unit.wholeNumbers && !Number.isInteger(quantity)) {
      invalid(`${item.name} comes in whole ${item.unit.symbol}.`);
    }
    if (!isISODate(body.neededBy) || body.neededBy < lagosDay(now)) {
      invalid("It's needed today or later.");
    }
    const last = Math.max(
      0,
      ...db.materialRequests.map((request) => Number(request.code.slice(3))),
    );
    const number = String(last + 1).padStart(4, "0");
    const request: MaterialRequest = {
      id: `mr_${number}`,
      code: `MR-${number}`,
      item: { id: item.id, name: item.name, unit: item.unit },
      quantity,
      note: optionalText(body.note, "The note", 200),
      project: { id: project.id, name: project.name },
      requestedBy: me(db),
      requestedAt: now.toISOString(),
      neededBy: body.neededBy,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      transfer: null,
    };
    db.materialRequests.push(request);
    return created(request, `/material-requests/${request.id}`);
  });

  router.post("/material-requests/:id/approve", ({ db, params, now }) =>
    decideRequest(db, params.id, "approved", now),
  );

  router.post("/material-requests/:id/reject", ({ db, params, now }) =>
    decideRequest(db, params.id, "rejected", now),
  );

  // Newest first.
  router.get("/purchase-orders", ({ db }) =>
    [...db.purchaseOrders].sort((a, b) => b.raisedAt.localeCompare(a.raisedAt)),
  );

  router.get("/purchase-orders/:id", ({ db, params }) => findOrder(db, params.id));

  // A new order, raised the same way as one drafted from a quote (see raiseOrder).
  router.post("/purchase-orders", ({ db, body, now }) => {
    const order = raiseOrder(db, readOrder(db, body, lagosDay(now)), now);
    return created(order, `/purchase-orders/${order.id}`);
  });

  router.post("/purchase-orders/:id/approve", ({ db, params, now }) =>
    decideOrder(db, params.id, "approve", now),
  );

  router.post("/purchase-orders/:id/reject", ({ db, params, now }) =>
    decideOrder(db, params.id, "reject", now),
  );

  router.get("/stock-movements/:id", ({ db, params }) => {
    const movement = db.stockMovements.find((entry) => entry.id === params.id);
    if (!movement) throw new HttpError(404, "not_found", "There's no stock movement with that id.");
    return movement;
  });

  /*
   * Stock moving between the company's own stores: the yard to a site, one
   * site to another. It can't send more than the store holds. Given an
   * approved material request, it sends that request, to its site's store.
   */
  router.post("/stock-transfers", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the transfer as a JSON object.");
    const item =
      db.stockItems.find((entry) => entry.id === body.itemId) ?? invalid("Choose an item.");
    const from =
      db.locations.find((entry) => entry.id === body.fromId) ??
      invalid("Choose where it comes from.");
    const to =
      db.locations.find((entry) => entry.id === body.toId) ?? invalid("Choose where it goes.");
    if (from.id === to.id) invalid("It has to go to a different store.");
    const quantity = readQuantity(body.quantity, `${item.unit.symbol} of ${item.name} to send`);
    const available = onHand(db, item.id, from.id);
    if (quantity > available) {
      invalid(
        `${from.name} has ${available} ${item.unit.symbol} of ${item.name}, so it can't send ${quantity}.`,
      );
    }

    let request: MaterialRequest | undefined;
    if (body.materialRequestId !== undefined) {
      request =
        db.materialRequests.find((entry) => entry.id === body.materialRequestId) ??
        invalid("There's no material request with that id.");
      if (request.status !== "approved") {
        throw new HttpError(409, "not_approved", `${request.code} hasn't been approved.`);
      }
      if (request.transfer) {
        throw new HttpError(
          409,
          "already_sent",
          `${request.code} was sent with ${request.transfer.code}.`,
        );
      }
      if (request.item.id !== item.id) invalid(`${request.code} is for ${request.item.name}.`);
      const projectId = request.project.id;
      const siteStore = db.locations.find((entry) => entry.project?.id === projectId);
      if (siteStore && siteStore.id !== to.id) {
        invalid(`${request.code} goes to ${siteStore.name}.`);
      }
    }

    db.sequences.transfer += 1;
    const code = `TRF-${String(db.sequences.transfer).padStart(4, "0")}`;
    adjustStock(db, item.id, from, -quantity);
    adjustStock(db, item.id, to, quantity);
    const movement: StockMovement = {
      id: `mov_${code.toLowerCase()}`,
      code,
      kind: "transfer",
      item: { id: item.id, name: item.name, unit: item.unit },
      quantity,
      from: from.name,
      to: to.name,
      reference: request?.code ?? null,
      by: me(db),
      at: now.toISOString(),
    };
    db.stockMovements.push(movement);
    if (request) {
      request.transfer = { code, from: { id: from.id, name: from.name }, at: movement.at };
    }
    return created(movement, `/stock-movements/${movement.id}`);
  });

  /*
   * A delivery against an order: a goods received note (GRN). The stock at
   * the order's store goes up, its lines record what's arrived, and it
   * becomes part delivered or received. Nothing can be received beyond what
   * was ordered: extra is the supplier's to collect.
   */
  router.post("/purchase-orders/:id/receive", ({ db, params, body, now }) => {
    const today = lagosDay(now);
    const order = findOrder(db, params.id);
    if (order.status !== "ordered" && order.status !== "part_delivered") {
      throw new HttpError(
        409,
        "not_receivable",
        order.status === "received"
          ? `${order.code} has been received in full.`
          : `${order.code} hasn't gone to the supplier, so nothing can arrive against it.`,
      );
    }
    if (!isRecord(body)) invalid("Send the delivery as a JSON object.");
    const receivedOn = body.receivedOn;
    if (!isISODate(receivedOn)) invalid("Date received must be a date, like 2026-10-30.");
    if (receivedOn > today) invalid("It can't have arrived in the future.");
    if (receivedOn < lagosDay(new Date(order.raisedAt))) {
      invalid("That's before the order was raised.");
    }
    let deliveryNote: string | null = null;
    if (body.deliveryNote !== undefined) {
      if (typeof body.deliveryNote !== "string" || body.deliveryNote.trim().length > 30) {
        invalid("Keep the delivery note number to 30 characters.");
      }
      deliveryNote = body.deliveryNote.trim() || null;
    }
    if (!Array.isArray(body.lines) || body.lines.length === 0) invalid("Say what arrived.");

    const arrivals = body.lines.map((raw: unknown) => {
      const entry = isRecord(raw) ? raw : {};
      const line =
        order.lines.find((candidate) => candidate.item.id === entry.itemId) ??
        invalid("Only items on the order can be received against it.");
      const quantity = readQuantity(
        entry.quantity,
        `${line.item.unit.symbol} of ${line.item.name} arrived`,
      );
      const outstanding = hundredths(line.quantity - line.received);
      if (quantity > outstanding) {
        invalid(
          `Only ${outstanding} ${line.item.unit.symbol} of ${line.item.name} is still to come.`,
        );
      }
      return { line, quantity };
    });

    db.sequences.receipt += 1;
    const code = `GRN-${String(db.sequences.receipt).padStart(4, "0")}`;
    // Today's delivery is stamped now; an earlier one, at noon on its day in Lagos.
    const at = receivedOn === today ? now.toISOString() : `${receivedOn}T11:00:00.000Z`;
    arrivals.forEach(({ line, quantity }, index) => {
      line.received = hundredths(line.received + quantity);
      adjustStock(db, line.item.id, order.deliverTo, quantity);
      db.stockMovements.push({
        id: `mov_${code.toLowerCase()}${arrivals.length > 1 ? `-${index + 1}` : ""}`,
        code,
        kind: "receipt",
        item: line.item,
        quantity,
        from: order.supplier.name,
        to: order.deliverTo.name,
        reference: deliveryNote ? `${order.code} · DN ${deliveryNote}` : order.code,
        by: me(db),
        at,
      });
    });
    order.status = order.lines.every((line) => line.received >= line.quantity)
      ? "received"
      : "part_delivered";
    return order;
  });
}
