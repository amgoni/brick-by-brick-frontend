import type { ClientInput } from "@/lib/api/types";
import { parseCsv } from "@/lib/csv";

/*
 * Clients' form rules: drafts hold text as typed, are checked on every submit,
 * and turn into request bodies. The server checks again
 * (mocks/routes/clients.ts), including names and emails already on file.
 */

export const LIMITS = { name: 120, contact: 80, email: 254, phone: 20 } as const;

export const hasErrors = (errors: object) => Object.values(errors).some(Boolean);

type Errors<T> = Partial<Record<keyof T, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s-]{7,20}$/;

export interface ClientDraft {
  name: string;
  contact: string;
  email: string;
  phone: string;
}

export const EMPTY_CLIENT: ClientDraft = { name: "", contact: "", email: "", phone: "" };

export function validateClient(draft: ClientDraft) {
  const errors: Errors<ClientDraft> = {};
  if (!draft.name.trim()) errors.name = "Enter the client's name.";
  const email = draft.email.trim();
  if (!email) errors.email = "Enter where invoices go.";
  else if (!EMAIL.test(email)) errors.email = "Enter an email address, like accounts@client.com.";
  const phone = draft.phone.trim();
  if (phone && !PHONE.test(phone)) errors.phone = "Enter a phone number, like 0803 210 4471.";
  return errors;
}

export function toClientInput(draft: ClientDraft): ClientInput {
  const contact = draft.contact.trim();
  const phone = draft.phone.trim();
  return {
    name: draft.name.trim(),
    email: draft.email.trim(),
    ...(contact && { contact }),
    ...(phone && { phone }),
  };
}

// ---------------------------------------------------------------------------
// Importing from a spreadsheet
// ---------------------------------------------------------------------------

/** The columns an import reads, by header; the order in the file doesn't matter. */
export const IMPORT_COLUMNS = ["Name", "Contact", "Email", "Phone"] as const;

export interface ImportRow {
  /** Its row in the file, counting the first after the header as 1. */
  row: number;
  input: ClientInput | null;
  name: string;
  /** Why it can't be imported, when it can't. */
  problem: string | null;
}

/**
 * Reads a CSV export from another system (or a template filled in by hand):
 * a header row naming the columns, then a client a row. Each row is checked
 * as the form would; the server checks again, including duplicates.
 */
export function readImport(text: string): { rows: ImportRow[]; error: string | null } {
  const [header, ...lines] = parseCsv(text);
  if (!header) return { rows: [], error: "The file is empty." };
  const index = (name: string) =>
    header.findIndex((cell) => cell.trim().toLowerCase() === name.toLowerCase());
  const at = Object.fromEntries(IMPORT_COLUMNS.map((name) => [name, index(name)]));
  if (at.Name === -1 || at.Email === -1) {
    return {
      rows: [],
      error: "The first row needs Name and Email columns (and Contact, Phone).",
    };
  }
  const cell = (cells: string[], name: (typeof IMPORT_COLUMNS)[number]) =>
    at[name] === -1 ? "" : (cells[at[name]!] ?? "").trim();

  const rows = lines.map((cells, position): ImportRow => {
    const name = cell(cells, "Name");
    const draft: ClientDraft = {
      name,
      contact: cell(cells, "Contact"),
      email: cell(cells, "Email"),
      phone: cell(cells, "Phone"),
    };
    const errors = validateClient(draft);
    const problem = Object.values(errors).find(Boolean) ?? null;
    return { row: position + 1, name, input: problem ? null : toClientInput(draft), problem };
  });
  return { rows, error: rows.length === 0 ? "There are no clients under the header row." : null };
}

/** A file to fill in, with the columns an import reads and an example row. */
export const IMPORT_TEMPLATE = `${IMPORT_COLUMNS.join(",")}\r\nAdebayo Holdings Ltd,"Tola Adebayo, Finance",accounts@adebayo.example,0803 000 1122\r\n`;

/** Marks rows that repeat a client on file, or a row above, so they're skipped. */
export function markDuplicates(
  rows: ImportRow[],
  existing: { name: string; email: string }[],
): ImportRow[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    if (!row.input) return row;
    const name = row.input.name.toLowerCase();
    const email = row.input.email.toLowerCase();
    const taken = existing.find(
      (client) => client.name.toLowerCase() === name || client.email.toLowerCase() === email,
    );
    if (taken) return { ...row, input: null, problem: `Already a client: ${taken.name}.` };
    if (seen.has(name) || seen.has(email)) {
      return { ...row, input: null, problem: "Repeats a row above." };
    }
    seen.add(name);
    seen.add(email);
    return row;
  });
}
