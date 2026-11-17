import type { PaymentRun, QuoteRequest, SupplierBill, SupplierDocumentKind } from "@/lib/api/types";
import {
  billStatus,
  me,
  nextPaymentRun,
  raiseOrder,
  toQuoteRequest,
  toSupplier,
  toSupplierBill,
  toSupplierDetail,
} from "../purchasing";
import {
  created,
  HttpError,
  invalid,
  isAmount,
  isISODate,
  isRecord,
  optionalText,
  type Router,
} from "../router";
import type { Db, QuoteRequestRecord, SupplierRecord } from "../seed";
import { lagosDay } from "../time";

const DOCUMENT_NAMES: Record<SupplierDocumentKind, string> = {
  incorporation: "certificate of incorporation",
  tax_clearance: "tax clearance certificate",
  agreement: "signed supplier agreement",
};

/**
 * Why a supplier can't be approved yet: a document that isn't on file, or
 * has expired. Null when it can be.
 */
function approvalBlocker(supplier: SupplierRecord, today: string): string | null {
  for (const kind of Object.keys(DOCUMENT_NAMES) as SupplierDocumentKind[]) {
    const document = supplier.documents.find((entry) => entry.kind === kind);
    if (!document) return `Its ${DOCUMENT_NAMES[kind]} isn't on file.`;
    if (document.expiresOn && document.expiresOn < today) {
      return `Its ${DOCUMENT_NAMES[kind]} has expired.`;
    }
  }
  return null;
}

/**
 * Reads and checks a new quote request: a catalogue item, delivered to a
 * store, by a date, from suppliers who can take orders.
 */
function readQuoteRequest(db: Db, body: unknown, today: string) {
  if (!isRecord(body)) invalid("Send the request as a JSON object.");
  const item =
    db.stockItems.find((entry) => entry.id === body.itemId) ?? invalid("Choose an item.");
  if (!isAmount(body.quantity) || body.quantity <= 0) invalid(`Enter how many ${item.unit}.`);
  const deliverTo =
    db.locations.find((entry) => entry.id === body.deliverToId) ?? invalid("Choose where it goes.");
  if (!isISODate(body.neededBy) || body.neededBy < today) invalid("It's needed today or later.");
  if (!isISODate(body.closesOn) || body.closesOn < today) invalid("Quotes close today or later.");
  if (body.closesOn > body.neededBy) invalid("Quotes have to close before it's needed.");
  if (!Array.isArray(body.supplierIds) || body.supplierIds.length === 0) {
    invalid("Ask at least one supplier.");
  }
  if (body.supplierIds.length > 10) invalid("Ask ten suppliers at most.");
  const invited = [...new Set(body.supplierIds as unknown[])].map((id) => {
    const supplier =
      db.suppliers.find((entry) => entry.id === id) ?? invalid("Choose suppliers from the list.");
    if (supplier.status === "blocked")
      invalid(`${supplier.name} is blocked, so it can't be asked.`);
    return supplier.id;
  });
  return {
    item,
    quantity: Math.round(body.quantity * 100) / 100,
    deliverTo,
    neededBy: body.neededBy,
    closesOn: body.closesOn,
    invited,
  };
}

function findSupplier(db: Db, id: string | undefined): SupplierRecord {
  const supplier = db.suppliers.find((entry) => entry.id === id);
  if (!supplier) throw new HttpError(404, "not_found", "There's no supplier with that id.");
  return supplier;
}

/**
 * Reads and checks the body of a new supplier. The form checks the same
 * things first; the server can't rely on that, so it checks again and says
 * what's wrong in words the form can show.
 */
function readSupplier(db: Db, body: unknown) {
  if (!isRecord(body)) invalid("Send the supplier as a JSON object.");

  const name = optionalText(body.name, "The name", 120);
  if (!name) invalid("Enter the supplier's name.");
  const taken = db.suppliers.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
  if (taken) throw new HttpError(409, "already_exists", `${taken.name} is already a supplier.`);

  if (!db.purchasing.supplierCategories.includes(body.category as string)) {
    invalid("Choose a category from the list.");
  }
  if (!db.purchasing.supplierPaymentTerms.includes(body.paymentTerms as string)) {
    invalid("Choose payment terms from the list.");
  }

  const phone = optionalText(body.phone, "The phone number", 20);
  if (phone && !/^\+?[\d\s-]{7,20}$/.test(phone))
    invalid("Enter a phone number, like 0803 210 4471.");

  const email = optionalText(body.email, "The email address", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    invalid("Enter an email address, like sales@supplier.com.");
  }

  return {
    name,
    category: body.category as string,
    paymentTerms: body.paymentTerms as string,
    contact: optionalText(body.contact, "The contact", 80),
    phone,
    email,
    note: optionalText(body.note, "The note", 500),
  };
}

function findQuoteRequest(db: Db, id: string | undefined): QuoteRequestRecord {
  const request = db.quoteRequests.find((entry) => entry.id === id);
  if (!request) throw new HttpError(404, "not_found", "There's no quote request with that id.");
  return request;
}

function findBill(db: Db, id: string | undefined) {
  const bill = db.supplierBills.find((entry) => entry.id === id);
  if (!bill) throw new HttpError(404, "not_found", "There's no bill with that id.");
  return bill;
}

export function registerSupplierRoutes(router: Router) {
  // A company deals with tens of suppliers, so the list comes whole, by name.
  router.get("/suppliers", ({ db }) =>
    [...db.suppliers]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((supplier) => toSupplier(db, supplier)),
  );

  router.get("/suppliers/:id", ({ db, params }) =>
    toSupplierDetail(db, findSupplier(db, params.id)),
  );

  /*
   * A new supplier starts under review: someone has to check its documents
   * (incorporation, tax clearance, a signed agreement) before it's approved.
   * It can be sent orders meanwhile; only a blocked supplier can't.
   */
  router.post("/suppliers", ({ db, body }) => {
    const fields = readSupplier(db, body);
    const base = `sup_${fields.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 16)}`;
    let id = base;
    for (let n = 2; db.suppliers.some((entry) => entry.id === id); n += 1) id = `${base}${n}`;

    const supplier: SupplierRecord = {
      id,
      ...fields,
      status: "under_review",
      bankAccount: null,
      documents: [],
      spendThisYear: 0,
      onTimeRate: null,
    };
    db.suppliers.push(supplier);
    return created(toSupplierDetail(db, supplier), `/suppliers/${id}`);
  });

  /*
   * Approving, blocking and unblocking are decisions, so they're actions,
   * each from the state it makes sense in (409 otherwise). A supplier is only
   * approved with its documents on file and in date: the server checks.
   */
  router.post("/suppliers/:id/approve", ({ db, params, now }) => {
    const supplier = findSupplier(db, params.id);
    if (supplier.status !== "under_review") {
      throw new HttpError(409, "not_under_review", `${supplier.name} isn't under review.`);
    }
    const blocker = approvalBlocker(supplier, lagosDay(now));
    if (blocker)
      throw new HttpError(
        409,
        "documents_missing",
        `${supplier.name} can't be approved yet. ${blocker}`,
      );
    supplier.status = "approved";
    return toSupplierDetail(db, supplier);
  });

  router.post("/suppliers/:id/block", ({ db, params, body }) => {
    const supplier = findSupplier(db, params.id);
    if (supplier.status === "blocked") {
      throw new HttpError(409, "already_blocked", `${supplier.name} is already blocked.`);
    }
    const reason = isRecord(body) && typeof body.reason === "string" ? body.reason.trim() : "";
    if (!reason) invalid("Say why it's blocked.");
    if (reason.length > 200) invalid("Keep the reason to 200 characters.");
    supplier.status = "blocked";
    supplier.note = `Blocked: ${reason}`;
    return toSupplierDetail(db, supplier);
  });

  // Unblocked, a supplier goes back under review rather than straight to approved.
  router.post("/suppliers/:id/unblock", ({ db, params }) => {
    const supplier = findSupplier(db, params.id);
    if (supplier.status !== "blocked") {
      throw new HttpError(409, "not_blocked", `${supplier.name} isn't blocked.`);
    }
    supplier.status = "under_review";
    return toSupplierDetail(db, supplier);
  });

  // A new request, sent to the suppliers chosen. Their quotes are recorded as they arrive.
  router.post("/quote-requests", ({ db, body, now }) => {
    const today = lagosDay(now);
    const fields = readQuoteRequest(db, body, today);
    db.sequences.quoteRequest += 1;
    const number = String(db.sequences.quoteRequest).padStart(4, "0");
    const request: QuoteRequestRecord = {
      id: `rfq_${number}`,
      code: `RFQ-${number}`,
      itemId: fields.item.id,
      description: fields.item.name,
      quantity: fields.quantity,
      unit: fields.item.unit,
      project: fields.deliverTo.project,
      deliverTo: { id: fields.deliverTo.id, name: fields.deliverTo.name },
      neededBy: fields.neededBy,
      closesOn: fields.closesOn,
      invited: fields.invited,
      quotes: [],
      award: null,
    };
    db.quoteRequests.push(request);
    return created(toQuoteRequest(db, request, today), `/quote-requests/${request.id}`);
  });

  router.get("/quote-requests/:id", ({ db, params, now }) =>
    toQuoteRequest(db, findQuoteRequest(db, params.id), lagosDay(now)),
  );

  /*
   * A quote that came in by phone, email or letter, typed in by a buyer. One
   * per supplier; a supplier who wasn't asked can still quote, and joins the
   * list of those asked.
   */
  router.post("/quote-requests/:id/quotes", ({ db, params, body, now }) => {
    const today = lagosDay(now);
    const request = findQuoteRequest(db, params.id);
    if (request.award) {
      throw new HttpError(
        409,
        "already_awarded",
        `${request.code} has been awarded, so it takes no more quotes.`,
      );
    }
    if (!isRecord(body)) invalid("Send the quote as a JSON object.");
    const supplier = findSupplier(db, body.supplierId as string);
    if (supplier.status === "blocked")
      invalid(`${supplier.name} is blocked, so its quote can't be taken.`);
    if (request.quotes.some((entry) => entry.supplierId === supplier.id)) {
      throw new HttpError(409, "already_quoted", `${supplier.name} has already quoted.`);
    }
    if (!isAmount(body.unitPrice) || body.unitPrice <= 0) invalid("Enter the price per unit.");
    const lead = body.leadTimeDays;
    if (!isAmount(lead) || !Number.isInteger(lead) || lead < 1 || lead > 365) {
      invalid("Delivery time is a whole number of days, 1 to 365.");
    }
    if (!db.purchasing.supplierPaymentTerms.includes(body.paymentTerms as string)) {
      invalid("Choose payment terms from the list.");
    }
    request.quotes.push({
      id: `qte_${request.code.slice(-4)}_${request.quotes.length + 1}`,
      supplierId: supplier.id,
      unitPrice: Math.round(body.unitPrice * 100) / 100,
      leadTimeDays: lead,
      paymentTerms: body.paymentTerms as string,
    });
    if (!request.invited.includes(supplier.id)) request.invited.push(supplier.id);
    return created(toQuoteRequest(db, request, today), `/quote-requests/${request.id}`);
  });

  // Newest first.
  router.get("/quote-requests", ({ db, now }): QuoteRequest[] =>
    [...db.quoteRequests]
      .sort((a, b) => b.code.localeCompare(a.code))
      .map((request) => toQuoteRequest(db, request, lagosDay(now))),
  );

  /*
   * Picking a quote drafts the purchase order from it, raised like any other:
   * over the threshold, it waits for approval before it goes to the supplier.
   * One-way, hence an action with a 409 once it's done.
   */
  router.post("/quote-requests/:id/award", ({ db, params, body, now }) => {
    const today = lagosDay(now);
    const request = findQuoteRequest(db, params.id);
    if (request.award) {
      throw new HttpError(409, "already_awarded", `${request.code} has already been awarded.`);
    }
    if (toQuoteRequest(db, request, today).status === "open") {
      throw new HttpError(409, "still_open", `${request.code} is still taking quotes.`);
    }

    const quoteId = isRecord(body) ? body.quoteId : undefined;
    const quote =
      request.quotes.find((entry) => entry.id === quoteId) ?? invalid("Choose one of its quotes.");
    const supplier = findSupplier(db, quote.supplierId);
    if (supplier.status === "blocked") {
      throw new HttpError(
        409,
        "supplier_blocked",
        `${supplier.name} is blocked, so it can't be sent orders.`,
      );
    }
    const item = db.stockItems.find((entry) => entry.id === request.itemId);
    if (!item || !request.deliverTo) {
      throw new HttpError(
        409,
        "not_orderable",
        `${request.description} isn't a catalogue item, so its order is raised by hand.`,
      );
    }

    const order = raiseOrder(
      db,
      {
        supplier,
        deliverTo: request.deliverTo,
        lines: [
          {
            item: { id: item.id, name: item.name, unit: item.unit },
            quantity: request.quantity,
            unitPrice: quote.unitPrice,
            received: 0,
          },
        ],
        expectedDelivery: request.neededBy >= today ? request.neededBy : null,
        notes: `From ${request.code}`,
      },
      now,
    );
    request.award = { quoteId: quote.id, purchaseOrder: { id: order.id, code: order.code } };
    return toQuoteRequest(db, request, today);
  });

  // Most urgent first.
  router.get("/supplier-bills", ({ db }): SupplierBill[] =>
    [...db.supplierBills]
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
      .map((bill) => toSupplierBill(db, bill)),
  );

  /*
   * Approving a bill puts it in the next payment run. Only a bill that
   * matches what was ordered and delivered (or a certified valuation) can be
   * approved: the server checks, whatever the screen offered.
   */
  router.post("/supplier-bills/:id/approve", ({ db, params, now }) => {
    const bill = findBill(db, params.id);
    const status = billStatus(db, bill);
    if (status === "on_hold" || status === "queried") {
      throw new HttpError(
        409,
        "does_not_match",
        `${bill.number} doesn't match what was ordered and delivered, so it can't be paid yet.`,
      );
    }
    if (status === "scheduled") {
      throw new HttpError(
        409,
        "already_approved",
        `${bill.number} is already approved for payment.`,
      );
    }
    bill.state = "scheduled";
    bill.scheduledFor = nextPaymentRun(lagosDay(now));
    bill.decidedBy = me(db);
    bill.decidedAt = now.toISOString();
    return toSupplierBill(db, bill);
  });

  /*
   * The payment run: every bill approved for payment is paid, today. In the
   * real thing this is a bank file and a reconciliation; here it records the
   * outcome.
   */
  router.post("/payment-runs", ({ db, now }): PaymentRun => {
    const today = lagosDay(now);
    const due = db.supplierBills.filter((bill) => bill.state === "scheduled");
    if (due.length === 0) {
      throw new HttpError(409, "nothing_scheduled", "No bills are approved for payment.");
    }
    for (const bill of due) {
      bill.state = "paid";
      bill.paidOn = today;
    }
    const bills = due.map((bill) => toSupplierBill(db, bill));
    return {
      paidOn: today,
      bills,
      total: Math.round(bills.reduce((total, bill) => total + bill.amount * 100, 0)) / 100,
    };
  });

  // Sends the supplier the difference (with the delivery note) and waits for a corrected bill.
  router.post("/supplier-bills/:id/query", ({ db, params, now }) => {
    const bill = findBill(db, params.id);
    if (billStatus(db, bill) !== "on_hold") {
      throw new HttpError(
        409,
        "nothing_to_query",
        `${bill.number} matches, so there's nothing to query.`,
      );
    }
    bill.state = "queried";
    bill.decidedBy = me(db);
    bill.decidedAt = now.toISOString();
    return toSupplierBill(db, bill);
  });
}
