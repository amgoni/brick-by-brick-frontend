import { toSupplier, toSupplierDetail } from "../purchasing";
import { created, HttpError, invalid, isRecord, optionalText, type Router } from "../router";
import type { Db, SupplierRecord } from "../seed";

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
   * A new supplier starts under review until someone approves it. It can be
   * sent orders meanwhile; only a blocked supplier can't.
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
      spendThisYear: 0,
      onTimeRate: null,
    };
    db.suppliers.push(supplier);
    return created(toSupplierDetail(db, supplier), `/suppliers/${id}`);
  });

  /*
   * Approving, blocking and unblocking are decisions, so they're actions,
   * each from the state it makes sense in (409 otherwise).
   */
  router.post("/suppliers/:id/approve", ({ db, params }) => {
    const supplier = findSupplier(db, params.id);
    if (supplier.status !== "under_review") {
      throw new HttpError(409, "not_under_review", `${supplier.name} isn't under review.`);
    }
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
}
