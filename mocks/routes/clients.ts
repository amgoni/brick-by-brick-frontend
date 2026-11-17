import type { Client, ClientKind, ImportResult, LeadSource } from "@/lib/api/types";
import { leadStage, toClientDetail, toClientSummary } from "../clients";
import { lapseReservations, reserve } from "../properties";
import { me } from "../purchasing";
import {
  created,
  HttpError,
  invalid,
  isAmount,
  isRecord,
  optionalText,
  requiredText,
  type Router,
} from "../router";
import type { Db, LeadRecord } from "../seed";
import { lagosDay } from "../time";

const KINDS = ["contract", "buyer"] as const satisfies readonly ClientKind[];
const ACTIVITY = ["call", "email", "meeting", "note"] as const;
const SOURCES = [
  "website",
  "referral",
  "social",
  "walk_in",
  "agent",
  "exhibition",
] as const satisfies readonly LeadSource[];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s-]{7,20}$/;
const IMPORT_LIMIT = 500;

function findClient(db: Db, id: string | undefined): Client {
  const client = db.clients.find((entry) => entry.id === id);
  if (!client) throw new HttpError(404, "not_found", "There's no client with that id.");
  return client;
}

function findLead(db: Db, id: string | undefined): LeadRecord {
  const lead = db.leads.find((entry) => entry.id === id);
  if (!lead) throw new HttpError(404, "not_found", "There's no enquiry with that id.");
  return lead;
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
  if (!KINDS.includes(body.kind as ClientKind)) {
    invalid("Say whether they're a contract client or a property buyer.");
  }
  const email = requiredText(body.email, "an email address for invoices", 254);
  if (!EMAIL.test(email)) invalid("Enter an email address, like accounts@client.com.");
  const phone = optionalText(body.phone, "The phone number", 20);
  if (phone && !PHONE.test(phone)) invalid("Enter a phone number, like 0803 210 4471.");
  const duplicate = duplicateOf(db, name, email);
  if (duplicate) throw new HttpError(409, "already_exists", duplicate);
  return {
    name,
    kind: body.kind as ClientKind,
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

  router.post("/clients/:id/activity", ({ db, params, body, now }) => {
    const client = findClient(db, params.id);
    if (!isRecord(body)) invalid("Send the activity as a JSON object.");
    if (!ACTIVITY.includes(body.kind as (typeof ACTIVITY)[number])) {
      invalid("Say whether it was a call, an email, a meeting or a note.");
    }
    db.sequences.activity += 1;
    db.clientActivity.push({
      id: `act_${String(db.sequences.activity).padStart(3, "0")}`,
      clientId: client.id,
      kind: body.kind as (typeof ACTIVITY)[number],
      at: now.toISOString(),
      summary: requiredText(body.summary, "what was discussed or agreed", 500),
      by: me(db),
    });
    return created(toClientDetail(db, client, now), `/clients/${client.id}`);
  });

  // The pipeline: open enquiries, most recently touched first. Won ones have left it.
  router.get("/leads", ({ db, now }) => {
    lapseReservations(db, lagosDay(now));
    return db.leads
      .flatMap((lead) => {
        const stage = leadStage(db, lead);
        if (stage !== lead.stage && stage !== null) lead.stage = stage;
        return stage === null ? [] : [lead];
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });

  router.post("/leads", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the enquiry as a JSON object.");
    const name = requiredText(body.name, "their name", 120);
    const development =
      db.developments.find((entry) => entry.id === body.developmentId) ??
      invalid("Choose the development they're interested in.");
    const interest = requiredText(body.interest, "what they're looking for", 80);
    if (!isAmount(body.budget) || body.budget <= 0) invalid("Enter their budget.");
    if (!SOURCES.includes(body.source as LeadSource)) invalid("Say how they found you.");
    const phone = optionalText(body.phone, "The phone number", 20);
    if (phone && !PHONE.test(phone)) invalid("Enter a phone number, like 0803 210 4471.");
    const email = optionalText(body.email, "The email address", 254);
    if (email && !EMAIL.test(email)) invalid("Enter an email address, like name@mail.com.");
    if (!phone && !email) invalid("Enter a phone number or an email, to reach them.");

    db.sequences.lead += 1;
    const lead: LeadRecord = {
      id: `led_${String(db.sequences.lead).padStart(2, "0")}`,
      name,
      phone,
      email,
      development: { id: development.id, name: development.name },
      interest,
      budget: Math.round(body.budget * 100) / 100,
      source: body.source as LeadSource,
      stage: "enquiry",
      viewingAt: null,
      offerSentOn: null,
      unit: null,
      client: null,
      updatedAt: now.toISOString(),
    };
    db.leads.push(lead);
    return created(lead, `/leads/${lead.id}`);
  });

  /*
   * Moving a lead on, a step at a time: a viewing, then an offer, then a
   * reserved unit. Each is a 409 from the wrong stage.
   */
  router.post("/leads/:id/viewing", ({ db, params, body, now }) => {
    const lead = findLead(db, params.id);
    if (lead.stage !== "enquiry" && lead.stage !== "viewing") {
      throw new HttpError(409, "wrong_stage", `${lead.name} is past viewing.`);
    }
    if (!isRecord(body) || typeof body.at !== "string" || Number.isNaN(Date.parse(body.at))) {
      invalid("Pick when the viewing is.");
    }
    if (Date.parse(body.at) < now.getTime()) invalid("Book the viewing for later than now.");
    lead.stage = "viewing";
    lead.viewingAt = new Date(body.at).toISOString();
    lead.updatedAt = now.toISOString();
    return lead;
  });

  router.post("/leads/:id/offer", ({ db, params, now }) => {
    const lead = findLead(db, params.id);
    if (lead.stage !== "viewing" && lead.stage !== "enquiry") {
      throw new HttpError(409, "wrong_stage", `${lead.name} already has an offer.`);
    }
    lead.stage = "offer";
    lead.offerSentOn = lagosDay(now);
    lead.updatedAt = now.toISOString();
    return lead;
  });

  /*
   * Reserving a unit for a lead makes them a client (or finds them, by name
   * or email) and holds the unit on the stacking plan, the same as reserving
   * from Properties.
   */
  router.post("/leads/:id/reserve", ({ db, params, body, now }) => {
    lapseReservations(db, lagosDay(now));
    const lead = findLead(db, params.id);
    if (lead.stage === "reserved") {
      throw new HttpError(409, "wrong_stage", `${lead.name} already has a unit reserved.`);
    }
    if (!isRecord(body)) invalid("Send the reservation as a JSON object.");
    const unit =
      db.units.find((entry) => entry.id === body.unitId) ?? invalid("Choose the unit to reserve.");
    if (unit.developmentId !== lead.development.id) {
      invalid(`Choose a unit in ${lead.development.name}.`);
    }
    if (!isAmount(body.fee) || body.fee < 0) invalid("Enter the reservation fee received.");

    const email = lead.email ?? `${lead.id}@leads.example`;
    const client =
      db.clients.find(
        (entry) =>
          entry.name.toLowerCase() === lead.name.toLowerCase() ||
          (lead.email !== null && entry.email.toLowerCase() === lead.email.toLowerCase()),
      ) ??
      addClient(db, { name: lead.name, kind: "buyer", contact: null, email, phone: lead.phone });
    const ref = { id: client.id, name: client.name };
    reserve(unit, ref, body.fee, me(db), now);
    lead.stage = "reserved";
    lead.client = ref;
    lead.unit = { id: unit.id, name: unit.code };
    lead.updatedAt = now.toISOString();
    return lead;
  });
}
