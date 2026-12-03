import type {
  ISODate,
  PurchaseOrder,
  PurchaseOrderLine,
  Ref,
  Supplier,
  SupplierDetail,
} from "@/lib/api/types";
import { orderTotals, type Db, type SupplierRecord } from "./seed";
import { lagosDay } from "./time";

/*
 * What's worked out about suppliers and orders rather than stored: how many
 * orders are open, and a new order's number, totals and status. The routes
 * read records through these, so the figures can't drift from the orders
 * they come from.
 */

export const me = (db: Db): Ref => ({ id: db.currentUser.id, name: db.currentUser.name });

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
  };
}

/**
 * Raises a purchase order. The server decides everything a client could get wrong or fake: the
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
