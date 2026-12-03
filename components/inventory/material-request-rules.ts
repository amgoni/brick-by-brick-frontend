import type { ISODate, MaterialRequestInput, UnitRef } from "@/lib/api/types";
import { parseNumber } from "@/lib/utils";

/** What the material request form holds while it's filled in: text, as typed or picked. */
export interface MaterialRequestDraft {
  projectId: string;
  itemId: string;
  quantity: string;
  neededBy: string;
  note: string;
}

export type MaterialRequestErrors = Partial<Record<keyof MaterialRequestDraft, string>>;

export const NOTE_LIMIT = 200;

/** Checks a request before it's sent. The server checks the same again. */
export function validateMaterialRequest(
  draft: MaterialRequestDraft,
  { unit, today }: { unit: UnitRef | undefined; today: ISODate },
): MaterialRequestErrors {
  const errors: MaterialRequestErrors = {};
  if (!draft.projectId) errors.projectId = "Choose the site it's for.";
  if (!draft.itemId) errors.itemId = "Choose what's needed.";
  const quantity = parseNumber(draft.quantity);
  if (quantity === null || quantity <= 0) {
    errors.quantity = unit ? `Enter how many ${unit.symbol}.` : "Enter a quantity.";
  } else if (unit?.wholeNumbers && !Number.isInteger(quantity)) {
    errors.quantity = `It comes in whole ${unit.symbol}.`;
  }
  if (!draft.neededBy) errors.neededBy = "Say when it's needed.";
  else if (draft.neededBy < today) errors.neededBy = "It's needed today or later.";
  if (draft.note.trim().length > NOTE_LIMIT) {
    errors.note = `Keep the note to ${NOTE_LIMIT} characters.`;
  }
  return errors;
}

/** The body of POST /material-requests. A blank note is left out. */
export function toMaterialRequestInput(draft: MaterialRequestDraft): MaterialRequestInput {
  return {
    projectId: draft.projectId,
    itemId: draft.itemId,
    quantity: parseNumber(draft.quantity) ?? 0,
    neededBy: draft.neededBy,
    ...(draft.note.trim() && { note: draft.note.trim() }),
  };
}
