import type {
  DeliveryInput,
  PurchaseOrder,
  PurchaseOrderInput,
  PurchaseOrderLine,
  StockItem,
  Supplier,
} from "@/lib/api/types";
import { parseNumber } from "@/lib/utils";

/** One line of the order as it's filled in. */
export interface OrderLineDraft {
  /** A stable key for React while lines are added and removed; not sent. */
  key: string;
  itemId: string;
  quantity: string;
  unitPrice: string;
}

/** What the form holds while it's filled in: text, exactly as typed or picked. */
export interface PurchaseOrderDraft {
  supplierId: string;
  deliverToId: string;
  lines: OrderLineDraft[];
  /** "2026-10-30", or "" for not given. */
  expectedDelivery: string;
  notes: string;
}

export type LineErrors = Partial<Record<"itemId" | "quantity" | "unitPrice", string>>;

export type DraftErrors = Partial<Record<Exclude<keyof PurchaseOrderDraft, "lines">, string>> & {
  /** By line key. */
  lines?: Record<string, LineErrors>;
};

export const NOTES_LIMIT = 500;
/** An order is for a delivery from one supplier; more than this is several orders. */
export const LINE_LIMIT = 20;

let lineCount = 0;

export function newOrderLine(fields: Partial<Omit<OrderLineDraft, "key">> = {}): OrderLineDraft {
  lineCount += 1;
  return { key: `order-line-${lineCount}`, itemId: "", quantity: "", unitPrice: "", ...fields };
}

/** Whether there's anything to fix. */
export const hasDraftErrors = (errors: DraftErrors) =>
  Object.values(errors).some((value) => value !== undefined);

/**
 * Checks a draft before it's sent: one message per field (and per line), in
 * words that say what to do. It runs on every submit even though the
 * controls already stop most mistakes (letters can't be typed into a
 * quantity, a past date can't be picked), because a rule that only lives in a
 * control is one paste away from being skipped.
 *
 * The server checks all of this again; it has to, since anything can send it
 * a request. These are the same rules, here so the form can say what's wrong
 * before it asks.
 */
export function validatePurchaseOrder(
  draft: PurchaseOrderDraft,
  { today, items, suppliers }: { today: string; items: StockItem[]; suppliers: Supplier[] },
): DraftErrors {
  const errors: DraftErrors = {};

  const supplier = suppliers.find((entry) => entry.id === draft.supplierId);
  if (!supplier) errors.supplierId = "Choose a supplier.";
  else if (supplier.status === "blocked") {
    errors.supplierId = `${supplier.name} is blocked, so it can't take new orders.`;
  }

  if (!draft.deliverToId) errors.deliverToId = "Choose where it should be delivered.";

  const lines: Record<string, LineErrors> = {};
  draft.lines.forEach((line, index) => {
    const found: LineErrors = {};
    const item = items.find((entry) => entry.id === line.itemId);
    if (!item) found.itemId = "Choose an item.";
    else {
      const first = draft.lines.findIndex((other) => other.itemId === line.itemId);
      if (first < index) found.itemId = `It's already on line ${first + 1}: add to that instead.`;
    }
    const quantity = parseNumber(line.quantity);
    if (quantity === null || quantity <= 0) {
      found.quantity = item ? `Enter how many ${item.unit.symbol}.` : "Enter a quantity.";
    }
    if (parseNumber(line.unitPrice) === null) found.unitPrice = "Enter the price per unit.";
    if (Object.keys(found).length > 0) lines[line.key] = found;
  });
  if (Object.keys(lines).length > 0) errors.lines = lines;

  if (draft.expectedDelivery && draft.expectedDelivery < today) {
    errors.expectedDelivery = "Pick today or a later date.";
  }

  if (draft.notes.trim().length > NOTES_LIMIT) {
    errors.notes = `Keep it to ${NOTES_LIMIT} characters.`;
  }

  return errors;
}

/**
 * The request body for a draft that passed `validatePurchaseOrder`. Optional
 * fields left blank are left out rather than sent as "".
 */
export function toPurchaseOrderInput(draft: PurchaseOrderDraft): PurchaseOrderInput {
  const notes = draft.notes.trim();
  return {
    supplierId: draft.supplierId,
    deliverToId: draft.deliverToId,
    lines: draft.lines.map((line) => ({
      itemId: line.itemId,
      quantity: parseNumber(line.quantity) ?? 0,
      unitPrice: parseNumber(line.unitPrice) ?? 0,
    })),
    ...(draft.expectedDelivery && { expectedDelivery: draft.expectedDelivery }),
    ...(notes && { notes }),
  };
}

/**
 * Subtotal, VAT and total as the draft stands, to the kobo, the way the server
 * works them out: each line to the kobo, VAT on the sum. Only a preview: the
 * order's real figures are the ones the server sends back. Lines without both
 * a quantity and a price don't count yet; null until one has them.
 */
export function previewTotals(
  draft: Pick<PurchaseOrderDraft, "lines">,
  vatRate: number,
): { subtotal: number; vat: number; total: number } | null {
  const amounts = draft.lines.flatMap((line) => {
    const quantity = parseNumber(line.quantity);
    const unitPrice = parseNumber(line.unitPrice);
    return quantity === null || unitPrice === null ? [] : [Math.round(quantity * unitPrice * 100)];
  });
  if (amounts.length === 0) return null;
  const subtotal = amounts.reduce((total, amount) => total + amount, 0);
  const vat = Math.round(subtotal * vatRate);
  return { subtotal: subtotal / 100, vat: vat / 100, total: (subtotal + vat) / 100 };
}

// ---------------------------------------------------------------------------
// Receiving a delivery
// ---------------------------------------------------------------------------

/** What arrived, as typed: a quantity per line (by item), the delivery note, the day. */
export interface DeliveryDraft {
  quantities: Record<string, string>;
  deliveryNote: string;
  receivedOn: string;
}

export type DeliveryErrors = Partial<Record<string, string>>;

export const DELIVERY_NOTE_LIMIT = 30;

/** What's still to come on a line, to the hundredth. */
export const outstanding = (line: PurchaseOrderLine) =>
  Math.round((line.quantity - line.received) * 100) / 100;

/**
 * Checks a delivery: nothing beyond what's still to come on a line, something
 * on at least one, and a day between the order and today. Errors are keyed
 * by item id, plus `receivedOn` and `lines` for the whole delivery.
 */
export function validateDelivery(
  draft: DeliveryDraft,
  { order, today }: { order: PurchaseOrder; today: string },
): DeliveryErrors {
  const errors: DeliveryErrors = {};
  let any = false;
  for (const line of order.lines) {
    const raw = draft.quantities[line.item.id] ?? "";
    if (!raw) continue;
    const quantity = parseNumber(raw);
    if (quantity === null || quantity < 0) errors[line.item.id] = "Enter a quantity.";
    else if (quantity > outstanding(line)) {
      errors[line.item.id] = `Only ${outstanding(line)} ${line.item.unit.symbol} still to come.`;
    } else if (quantity > 0) any = true;
  }
  if (!any && Object.keys(errors).length === 0) errors.lines = "Enter what arrived.";
  if (!draft.receivedOn) errors.receivedOn = "Choose the day it arrived.";
  else if (draft.receivedOn > today) errors.receivedOn = "It can't have arrived in the future.";
  return errors;
}

/** Lines with nothing received are left out; a blank delivery note is too. */
export function toDeliveryInput(draft: DeliveryDraft): DeliveryInput {
  const deliveryNote = draft.deliveryNote.trim();
  return {
    receivedOn: draft.receivedOn,
    ...(deliveryNote && { deliveryNote }),
    lines: Object.entries(draft.quantities)
      .map(([itemId, raw]) => ({ itemId, quantity: parseNumber(raw) ?? 0 }))
      .filter((line) => line.quantity > 0),
  };
}
