import type { EmploymentType, StaffInput } from "@/lib/api/types";

/*
 * Staff's form rules: each draft holds text as typed, is checked on every
 * submit, and turns into a request body. The server checks the same again
 * (mocks/routes/staff.ts) and has the last word.
 */

export const LIMITS = { name: 80, role: 60, phone: 20 } as const;

export const hasErrors = (errors: object) => Object.values(errors).some(Boolean);

type Errors<T> = Partial<Record<keyof T, string>>;

const PHONE = /^\+?[\d\s-]{7,20}$/;

export interface PersonDraft {
  name: string;
  role: string;
  employment: "" | EmploymentType;
  workplaceId: string;
  phone: string;
}

export const EMPTY_PERSON: PersonDraft = {
  name: "",
  role: "",
  employment: "",
  workplaceId: "",
  phone: "",
};

export function validatePerson(draft: PersonDraft) {
  const errors: Errors<PersonDraft> = {};
  if (!draft.name.trim()) errors.name = "Enter their name.";
  if (!draft.role.trim()) errors.role = "Enter their role, like Site engineer.";
  if (!draft.employment) errors.employment = "Choose how they're employed.";
  if (!draft.workplaceId) errors.workplaceId = "Choose where they're based.";
  const phone = draft.phone.trim();
  if (phone && !PHONE.test(phone)) errors.phone = "Enter a phone number, like 0803 210 4471.";
  return errors;
}

/** The body for a draft that passed `validatePerson`. A blank phone is left out. */
export function toStaffInput(draft: PersonDraft): StaffInput {
  const phone = draft.phone.trim();
  return {
    name: draft.name.trim(),
    role: draft.role.trim(),
    employment: draft.employment as EmploymentType,
    workplaceId: draft.workplaceId,
    ...(phone && { phone }),
  };
}
