import type { Client, ImportResult } from "@/lib/api/types";
import { toClientDetail, toClientSummary } from "../clients";
import {
  created,
  HttpError,
  invalid,
  isRecord,
  optionalText,
  requiredText,
  type Router,
} from "../router";
import type { Db } from "../seed";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s-]{7,20}$/;
const IMPORT_LIMIT = 500;

function findClient(db: Db, id: string | undefined): Client {
  const client = db.clients.find((entry) => entry.id === id);
  if (!client) throw new HttpError(404, "not_found", "There's no client with that id.");
  return client;
}

/** The same client already on file: same name, or same email. Null if there isn't one. */
function duplicateOf(db: Db, name: string, email: string): string | null {
  const taken = db.clients.find(
    (entry) =>
      entry.name.toLowerCase() === name.toLowerCase() ||
      entry.email.toLowerCase() === email.toLowerCase(),
  );
  if (!taken) return null;
  return taken.name.toLowerCase() === name.toLowerCase()
    ? `${taken.name} is already a client.`
    : `${email} is already ${taken.name}'s email.`;
}

/** Reads and checks a client (POST /clients, and each row of an import). */
function readClient(db: Db, body: unknown): Omit<Client, "id"> {
  if (!isRecord(body)) invalid("Send the client as a JSON object.");
  const name = requiredText(body.name, "the client's name", 120);
  const email = requiredText(body.email, "an email address for invoices", 254);
  if (!EMAIL.test(email)) invalid("Enter an email address, like accounts@client.com.");
  const phone = optionalText(body.phone, "The phone number", 20);
  if (phone && !PHONE.test(phone)) invalid("Enter a phone number, like 0803 210 4471.");
  const duplicate = duplicateOf(db, name, email);
  if (duplicate) throw new HttpError(409, "already_exists", duplicate);
  return {
    name,
    contact: optionalText(body.contact, "The contact", 80),
    email,
    phone,
  };
}

function addClient(db: Db, fields: Omit<Client, "id">): Client {
  const base = `cli_${fields.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 16)}`;
  let id = base;
  for (let n = 2; db.clients.some((entry) => entry.id === id); n += 1) id = `${base}${n}`;
  const client = { id, ...fields };
  db.clients.push(client);
  return client;
}

export function registerClientRoutes(router: Router) {
  // Tens of clients, not thousands: the directory comes whole, by name.
  router.get("/clients", ({ db, now }) =>
    [...db.clients]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((client) => toClientSummary(db, client, now)),
  );

  router.get("/clients/:id", ({ db, params, now }) =>
    toClientDetail(db, findClient(db, params.id), now),
  );

  router.post("/clients", ({ db, body, now }) => {
    const client = addClient(db, readClient(db, body));
    return created(toClientDetail(db, client, now), `/clients/${client.id}`);
  });

  /*
   * Many at once, from a spreadsheet. Each row is checked like a new client;
   * the ones that fail are skipped with the reason, the rest are added. Rows
   * count from 1, as a spreadsheet's do after its header.
   */
  router.post("/clients/import", ({ db, body, now }): ImportResult => {
    if (!isRecord(body) || !Array.isArray(body.clients)) invalid("Send { clients: [...] }.");
    if (body.clients.length === 0) invalid("There are no rows to import.");
    if (body.clients.length > IMPORT_LIMIT) {
      invalid(`Import ${IMPORT_LIMIT} rows at most at a time.`);
    }
    const result: ImportResult = { created: [], skipped: [] };
    body.clients.forEach((row: unknown, index) => {
      try {
        const client = addClient(db, readClient(db, row));
        result.created.push(toClientSummary(db, client, now));
      } catch (error) {
        if (!(error instanceof HttpError)) throw error;
        const name = isRecord(row) && typeof row.name === "string" ? row.name : "";
        result.skipped.push({ row: index + 1, name, reason: error.message });
      }
    });
    return result;
  });
}
