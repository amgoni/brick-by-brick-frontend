import type { StockTransferInput } from "@/lib/api/types";
import { parseNumber } from "@/lib/utils";

/** What the transfer form holds while it's filled in: text, as typed or picked. */
export interface TransferDraft {
  itemId: string;
  fromId: string;
  toId: string;
  quantity: string;
}

export type TransferErrors = Partial<Record<keyof TransferDraft, string>>;

/**
 * Checks a transfer before it's sent. `available` is what the chosen store
 * holds of the chosen item, from the stock list the form already has; the
 * server checks against its own figure, which is the one that counts.
 */
export function validateTransfer(
  draft: TransferDraft,
  { available, unit }: { available: number; unit: string | undefined },
): TransferErrors {
  const errors: TransferErrors = {};
  if (!draft.itemId) errors.itemId = "Choose an item.";
  if (!draft.fromId) errors.fromId = "Choose where it comes from.";
  if (!draft.toId) errors.toId = "Choose where it goes.";
  else if (draft.toId === draft.fromId) errors.toId = "Choose a different store.";
  const quantity = parseNumber(draft.quantity);
  if (quantity === null || quantity <= 0) {
    errors.quantity = unit ? `Enter how many ${unit}.` : "Enter a quantity.";
  } else if (draft.fromId && quantity > available) {
    errors.quantity = `Only ${available}${unit ? ` ${unit}` : ""} there.`;
  }
  return errors;
}

export function toTransferInput(
  draft: TransferDraft,
  materialRequestId: string | undefined,
): StockTransferInput {
  return {
    itemId: draft.itemId,
    fromId: draft.fromId,
    toId: draft.toId,
    quantity: parseNumber(draft.quantity) ?? 0,
    ...(materialRequestId && { materialRequestId }),
  };
}
