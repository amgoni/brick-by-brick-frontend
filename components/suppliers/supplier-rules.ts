import type { QuoteInput, QuoteRequestInput, Supplier, SupplierInput } from "@/lib/api/types";
import { parseNumber } from "@/lib/utils";

/** What the new-supplier form holds while it's filled in: text, as typed or picked. */
export interface SupplierDraft {
  name: string;
  category: string;
  paymentTerms: string;
  contact: string;
  phone: string;
  email: string;
  note: string;
}

export type SupplierErrors = Partial<Record<keyof SupplierDraft, string>>;

export const SUPPLIER_LIMITS = {
  name: 120,
  contact: 80,
  phone: 20,
  email: 254,
  note: 500,
} as const;

const PHONE = /^\+?[\d\s-]{7,20}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Checks a new supplier before it's sent, one message per field. The server
 * checks the same again, including the name: two people can add the same
 * supplier at once, and only the server sees both.
 */
export function validateSupplier(
  draft: SupplierDraft,
  { suppliers }: { suppliers: Supplier[] },
): SupplierErrors {
  const errors: SupplierErrors = {};
  const name = draft.name.trim();
  if (!name) errors.name = "Enter the supplier's name.";
  else {
    const taken = suppliers.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
    if (taken) errors.name = `${taken.name} is already a supplier.`;
  }
  if (!draft.category) errors.category = "Choose a category.";
  if (!draft.paymentTerms) errors.paymentTerms = "Choose their payment terms.";
  const phone = draft.phone.trim();
  if (phone && !PHONE.test(phone)) errors.phone = "Enter a phone number, like 0803 210 4471.";
  const email = draft.email.trim();
  if (email && !EMAIL.test(email)) {
    errors.email = "Enter an email address, like sales@supplier.com.";
  }
  return errors;
}

/** The request body for a draft that passed `validateSupplier`. Blank optional fields are left out. */
export function toSupplierInput(draft: SupplierDraft): SupplierInput {
  const optional = (value: string) => value.trim() || undefined;
  const contact = optional(draft.contact);
  const phone = optional(draft.phone);
  const email = optional(draft.email);
  const note = optional(draft.note);
  return {
    name: draft.name.trim(),
    category: draft.category,
    paymentTerms: draft.paymentTerms,
    ...(contact && { contact }),
    ...(phone && { phone }),
    ...(email && { email }),
    ...(note && { note }),
  };
}

// ---------------------------------------------------------------------------
// Asking for quotes, and recording one that came in
// ---------------------------------------------------------------------------

export interface QuoteRequestDraft {
  itemId: string;
  quantity: string;
  deliverToId: string;
  neededBy: string;
  closesOn: string;
  supplierIds: string[];
}

export type QuoteRequestErrors = Partial<Record<keyof QuoteRequestDraft, string>>;

/** At most this many suppliers on one request, as the server allows. */
export const MAX_INVITED = 10;

export function validateQuoteRequest(
  draft: QuoteRequestDraft,
  { today }: { today: string },
): QuoteRequestErrors {
  const errors: QuoteRequestErrors = {};
  if (!draft.itemId) errors.itemId = "Choose an item.";
  const quantity = parseNumber(draft.quantity);
  if (quantity === null || quantity <= 0) errors.quantity = "Enter how much.";
  if (!draft.deliverToId) errors.deliverToId = "Choose where it goes.";
  if (!draft.neededBy) errors.neededBy = "Choose when it's needed.";
  else if (draft.neededBy < today) errors.neededBy = "Pick today or later.";
  if (!draft.closesOn) errors.closesOn = "Choose when quotes close.";
  else if (draft.closesOn < today) errors.closesOn = "Pick today or later.";
  else if (draft.neededBy && draft.closesOn > draft.neededBy) {
    errors.closesOn = "Quotes have to close before it's needed.";
  }
  if (draft.supplierIds.length === 0) errors.supplierIds = "Ask at least one supplier.";
  else if (draft.supplierIds.length > MAX_INVITED) {
    errors.supplierIds = `Ask ${MAX_INVITED} suppliers at most.`;
  }
  return errors;
}

export function toQuoteRequestInput(draft: QuoteRequestDraft): QuoteRequestInput {
  return {
    itemId: draft.itemId,
    quantity: parseNumber(draft.quantity) ?? 0,
    deliverToId: draft.deliverToId,
    neededBy: draft.neededBy,
    closesOn: draft.closesOn,
    supplierIds: draft.supplierIds,
  };
}

export interface QuoteDraft {
  supplierId: string;
  unitPrice: string;
  leadTimeDays: string;
  paymentTerms: string;
}

export type QuoteErrors = Partial<Record<keyof QuoteDraft, string>>;

export function validateQuote(draft: QuoteDraft): QuoteErrors {
  const errors: QuoteErrors = {};
  if (!draft.supplierId) errors.supplierId = "Choose who quoted.";
  const price = parseNumber(draft.unitPrice);
  if (price === null || price <= 0) errors.unitPrice = "Enter the price per unit.";
  const lead = parseNumber(draft.leadTimeDays);
  if (lead === null || lead < 1 || lead > 365) errors.leadTimeDays = "Enter 1 to 365 days.";
  if (!draft.paymentTerms) errors.paymentTerms = "Choose their terms.";
  return errors;
}

export function toQuoteInput(draft: QuoteDraft): QuoteInput {
  return {
    supplierId: draft.supplierId,
    unitPrice: parseNumber(draft.unitPrice) ?? 0,
    leadTimeDays: parseNumber(draft.leadTimeDays) ?? 0,
    paymentTerms: draft.paymentTerms,
  };
}
