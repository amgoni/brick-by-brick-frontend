import type {
  BillCheck,
  ISODate,
  PurchaseOrder,
  PurchaseOrderLine,
  Quote,
  QuoteRequest,
  Ref,
  Supplier,
  SupplierBill,
  SupplierBillStatus,
  SupplierDetail,
} from "@/lib/api/types";
import {
  orderTotals,
  type Db,
  type QuoteRequestRecord,
  type SupplierBillRecord,
  type SupplierRecord,
} from "./seed";
import { lagosDay, nextWeekday } from "./time";

/*
 * Everything about suppliers, quotes and bills that's worked out rather than
 * stored: how many orders are open, how quotes compare, whether a bill
 * matches what was ordered and delivered. The routes read records through
 * these, so the figures can't drift from the orders they come from.
 */

const toKobo = (naira: number) => Math.round(naira * 100);

export const me = (db: Db): Ref => ({ id: db.currentUser.id, name: db.currentUser.name });

/** Suppliers are paid in a weekly run, on Fridays. A bill approved on a Friday goes in the next one. */
export const nextPaymentRun = (today: ISODate) => nextWeekday(today, 5);

const OPEN_ORDER = new Set<PurchaseOrder["status"]>([
  "awaiting_approval",
  "ordered",
  "part_delivered",
]);

export function toSupplier(db: Db, supplier: SupplierRecord): Supplier {
  return {
    id: supplier.id,
    name: supplier.name,
    category: supplier.category,
    status: supplier.status,
    contact: supplier.contact,
    phone: supplier.phone,
    paymentTerms: supplier.paymentTerms,
    spendThisYear: supplier.spendThisYear,
    onTimeRate: supplier.onTimeRate,
    openOrders: db.purchaseOrders.filter(
      (order) => order.supplier.id === supplier.id && OPEN_ORDER.has(order.status),
    ).length,
  };
}

export function toSupplierDetail(db: Db, supplier: SupplierRecord): SupplierDetail {
  return {
    ...toSupplier(db, supplier),
    email: supplier.email,
    note: supplier.note,
    bankAccount: supplier.bankAccount && {
      bankName: supplier.bankAccount.bankName,
      last4: supplier.bankAccount.accountNumber.slice(-4),
    },
    documents: supplier.documents,
  };
}

/**
 * Raises a purchase order, for the order form and for an awarded quote
 * alike. The server decides everything a client could get wrong or fake: the
 * number, the totals, who raised it, and whether it waits for approval (over
 * the threshold) or goes straight to the supplier.
 */
export function raiseOrder(
  db: Db,
  fields: {
    supplier: Ref;
    deliverTo: Ref;
    lines: PurchaseOrderLine[];
    expectedDelivery: ISODate | null;
    notes: string | null;
  },
  now: Date,
): PurchaseOrder {
  const totals = orderTotals(fields.lines, db.purchasing.vatRate);
  db.sequences.purchaseOrder += 1;
  const number = String(db.sequences.purchaseOrder).padStart(4, "0");
  const order: PurchaseOrder = {
    id: `po_${number}`,
    code: `PO-${lagosDay(now).slice(0, 4)}-${number}`,
    supplier: { id: fields.supplier.id, name: fields.supplier.name },
    deliverTo: { id: fields.deliverTo.id, name: fields.deliverTo.name },
    lines: fields.lines,
    ...totals,
    status: totals.total > db.purchasing.approvalThreshold ? "awaiting_approval" : "ordered",
    raisedBy: me(db),
    raisedAt: now.toISOString(),
    expectedDelivery: fields.expectedDelivery,
    notes: fields.notes,
    decidedBy: null,
    decidedAt: null,
  };
  db.purchaseOrders.push(order);
  return order;
}

/**
 * How quotes compare. Each scores up to 1: 60% for price (the cheapest gets
 * it all, dearer ones a share), 20% for delivery time (the same, against the
 * quickest), and 20% for the supplier's on-time record. A supplier with no
 * deliveries yet scores nothing there: an unknown isn't a good record.
 */
function scoreQuotes(db: Db, request: QuoteRequestRecord): Quote[] {
  const cheapest = Math.min(...request.quotes.map((entry) => entry.unitPrice));
  const quickest = Math.min(...request.quotes.map((entry) => entry.leadTimeDays));
  const scored = request.quotes.map((entry): Quote => {
    const supplier = db.suppliers.find((candidate) => candidate.id === entry.supplierId)!;
    const score =
      0.6 * (cheapest / entry.unitPrice) +
      0.2 * (quickest / entry.leadTimeDays) +
      0.2 * (supplier.onTimeRate ?? 0);
    return {
      id: entry.id,
      supplier: { id: supplier.id, name: supplier.name },
      supplierStatus: supplier.status,
      onTimeRate: supplier.onTimeRate,
      unitPrice: entry.unitPrice,
      total: toKobo(request.quantity * entry.unitPrice) / 100,
      leadTimeDays: entry.leadTimeDays,
      paymentTerms: entry.paymentTerms,
      score: Math.round(score * 1000) / 1000,
      bestValue: false,
    };
  });
  scored.sort((a, b) => b.score - a.score);
  if (scored[0]) scored[0].bestValue = true;
  return scored;
}

export function toQuoteRequest(db: Db, request: QuoteRequestRecord, today: ISODate): QuoteRequest {
  const item = request.itemId && db.stockItems.find((entry) => entry.id === request.itemId);
  return {
    id: request.id,
    code: request.code,
    item: item ? { id: item.id, name: item.name, unit: item.unit } : null,
    description: request.description,
    quantity: request.quantity,
    unit: request.unit,
    project: request.project,
    deliverTo: request.deliverTo,
    neededBy: request.neededBy,
    closesOn: request.closesOn,
    invited: request.invited.map((id) => {
      const supplier = db.suppliers.find((entry) => entry.id === id)!;
      return { id: supplier.id, name: supplier.name };
    }),
    quotes: scoreQuotes(db, request),
    // ISO dates compare correctly as strings.
    status: request.award
      ? "awarded"
      : request.closesOn < today || request.quotes.length >= request.invited.length
        ? "ready"
        : "open",
    award: request.award,
  };
}

/** The bill's total, VAT included. A subcontract valuation is billed as certified. */
export function billAmount(db: Db, bill: SupplierBillRecord): number {
  const { against } = bill;
  switch (against.kind) {
    case "purchase_order":
      return orderTotals(
        [{ quantity: against.billedQuantity, unitPrice: against.billedUnitPrice }],
        db.purchasing.vatRate,
      ).total;
    case "hire":
      return orderTotals(
        [{ quantity: against.days, unitPrice: against.dayRate }],
        db.purchasing.vatRate,
      ).total;
    case "subcontract":
      return against.amount;
  }
}

/**
 * The three-way match: the bill against the order (what was agreed) and the
 * delivery (what arrived). Billing for more than has arrived, or at a price
 * the order didn't agree, puts it on hold. Orders here have one line; the
 * real backend will match line by line.
 */
export function billCheck(db: Db, bill: SupplierBillRecord): BillCheck {
  const { against } = bill;
  switch (against.kind) {
    case "purchase_order": {
      const line = db.purchaseOrders.find((order) => order.id === against.orderId)?.lines[0];
      if (!line) throw new Error(`Bill ${bill.number} is against an order that doesn't exist.`);
      if (against.billedQuantity > line.received) {
        return {
          result: "quantity_differs",
          billed: against.billedQuantity,
          received: line.received,
          unit: line.item.unit,
        };
      }
      if (toKobo(against.billedUnitPrice) !== toKobo(line.unitPrice)) {
        return {
          result: "price_differs",
          billed: against.billedUnitPrice,
          ordered: line.unitPrice,
          unit: line.item.unit,
        };
      }
      return { result: "matched" };
    }
    case "hire":
      return { result: "hire_days", days: against.days, dayRate: against.dayRate };
    case "subcontract":
      return {
        result: "certified",
        valuation: against.valuation,
        certifiedBy: against.certifiedBy,
      };
  }
}

const isMismatch = (check: BillCheck) =>
  check.result === "quantity_differs" || check.result === "price_differs";

/**
 * A mismatch holds a bill until it's queried, and a query stands until the
 * bill matches. Once the rest of a delivery arrives, a short-delivered bill
 * matches again and is ready to approve, queried or not.
 */
export function billStatus(db: Db, bill: SupplierBillRecord): SupplierBillStatus {
  if (bill.state === "paid") return "paid";
  if (bill.state === "scheduled") return "scheduled";
  if (!isMismatch(billCheck(db, bill))) return "to_approve";
  return bill.state === "queried" ? "queried" : "on_hold";
}

export function toSupplierBill(db: Db, bill: SupplierBillRecord): SupplierBill {
  const { against } = bill;
  const code =
    against.kind === "purchase_order"
      ? (db.purchaseOrders.find((order) => order.id === against.orderId)?.code ?? "")
      : against.code;
  return {
    id: bill.id,
    number: bill.number,
    supplier: bill.supplier,
    against: { kind: against.kind, code },
    amount: billAmount(db, bill),
    receivedOn: bill.receivedOn,
    dueOn: bill.dueOn,
    check: billCheck(db, bill),
    status: billStatus(db, bill),
    scheduledFor: bill.scheduledFor,
    paidOn: bill.paidOn,
    decidedBy: bill.decidedBy,
    decidedAt: bill.decidedAt,
  };
}
