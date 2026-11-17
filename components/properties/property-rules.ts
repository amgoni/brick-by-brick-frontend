import type { PropertyUnit, ReserveInput, SellInput } from "@/lib/api/types";
import { parseNumber } from "@/lib/utils";

/*
 * Properties' form rules: drafts hold text as typed, are checked on every
 * submit, and turn into request bodies. The server checks again
 * (mocks/routes/properties.ts) and has the last word, on who reserved what.
 */

/** The share of the list price a reservation fee usually is. */
export const RESERVATION_FEE_RATE = 0.05;

/** The payment plans offered: all at once, or in instalments over the build. */
export const INSTALMENT_CHOICES = [1, 2, 3, 4, 6, 8, 12] as const;

export const hasErrors = (errors: object) => Object.values(errors).some(Boolean);

type Errors<T> = Partial<Record<keyof T, string>>;

export interface ReserveDraft {
  clientId: string;
  fee: string;
  agentId: string;
}

export const reserveDraft = (unit: PropertyUnit): ReserveDraft => ({
  clientId: "",
  fee: String(Math.round(unit.listPrice * RESERVATION_FEE_RATE)),
  agentId: "",
});

export function validateReserve(draft: ReserveDraft) {
  const errors: Errors<ReserveDraft> = {};
  if (!draft.clientId) errors.clientId = "Choose who it's reserved for.";
  if (parseNumber(draft.fee) === null) errors.fee = "Enter the fee received, or 0.";
  return errors;
}

export function toReserveInput(draft: ReserveDraft): ReserveInput {
  return {
    clientId: draft.clientId,
    fee: parseNumber(draft.fee) ?? 0,
    ...(draft.agentId && { agentId: draft.agentId }),
  };
}

export interface SaleDraft {
  developmentId: string;
  unitId: string;
  clientId: string;
  price: string;
  instalments: string;
  agentId: string;
}

export function validateSale(draft: SaleDraft, { unit }: { unit: PropertyUnit | undefined }) {
  const errors: Errors<SaleDraft> = {};
  if (!draft.developmentId) errors.developmentId = "Choose the development.";
  if (!draft.unitId) errors.unitId = "Choose the unit.";
  if (!draft.clientId) errors.clientId = "Choose the buyer.";
  else if (unit?.status === "reserved" && unit.client && unit.client.id !== draft.clientId) {
    errors.clientId = `It's reserved for ${unit.client.name}. Release it first to sell to someone else.`;
  }
  const price = parseNumber(draft.price);
  if (!price) errors.price = "Enter the agreed price.";
  if (!draft.instalments) errors.instalments = "Choose the payment plan.";
  return errors;
}

export function toSellInput(draft: SaleDraft): SellInput {
  return {
    clientId: draft.clientId,
    price: parseNumber(draft.price) ?? 0,
    instalments: Number(draft.instalments),
    ...(draft.agentId && { agentId: draft.agentId }),
  };
}
