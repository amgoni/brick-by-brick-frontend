import type {
  ClientActivity,
  ClientDetail,
  ClientLink,
  ClientSummary,
  Lead,
  Client,
} from "@/lib/api/types";
import { balanceOf, invoiceStatus } from "./invoicing";
import type { Db, LeadRecord } from "./seed";
import { lagosDay } from "./time";

/*
 * How the server presents clients. Everything but who they are is worked out
 * from other records: what they're linked to (projects, units), what they owe
 * (invoices), and their timeline (what was logged, plus invoices sent and paid).
 */

const kobo = (amount: number) => Math.round(amount * 100);
const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + kobo(amount), 0) / 100;

function links(db: Db, client: Client): ClientLink[] {
  const projects = db.projects
    .filter((project) => project.client?.id === client.id)
    .map((project) => ({
      kind: "project" as const,
      id: project.id,
      name: project.name,
      developmentId: null,
    }));
  const units = db.units
    .filter((unit) => unit.client?.id === client.id)
    .map((unit) => {
      const development = db.developments.find((entry) => entry.id === unit.developmentId);
      return {
        kind: "unit" as const,
        id: unit.id,
        name: `${development?.name ?? "Unit"} · ${unit.code}`,
        developmentId: unit.developmentId,
      };
    });
  return [...projects, ...units];
}

/** Invoices sent, reminders and payments, as timeline lines. Drafts and views are left out. */
function invoiceActivity(db: Db, client: Client): ClientActivity[] {
  return db.invoices
    .filter((invoice) => invoice.client.id === client.id && invoice.state === "issued")
    .flatMap((invoice) =>
      invoice.activity
        .filter((event) => /^(Sent|Reminder|Second reminder|Payment)/.test(event.title))
        .map((event) => ({
          id: event.id,
          kind: event.title.startsWith("Payment") ? ("payment" as const) : ("invoice" as const),
          at: event.at,
          summary: `${invoice.number}: ${event.title}`,
          by: event.by,
        })),
    );
}

function timeline(db: Db, client: Client): ClientActivity[] {
  const logged = db.clientActivity
    .filter((entry) => entry.clientId === client.id)
    .map(({ id, kind, at, summary, by }) => ({ id, kind, at, summary, by }));
  return [...logged, ...invoiceActivity(db, client)].sort((a, b) => b.at.localeCompare(a.at));
}

export function toClientSummary(db: Db, client: Client, now: Date): ClientSummary {
  const today = lagosDay(now);
  const invoices = db.invoices.filter(
    (invoice) => invoice.client.id === client.id && invoice.state === "issued",
  );
  return {
    ...client,
    links: links(db, client),
    outstanding: sum(invoices.map(balanceOf)),
    overdue: sum(
      invoices.filter((invoice) => invoiceStatus(invoice, today) === "overdue").map(balanceOf),
    ),
    lastContact: timeline(db, client)[0]?.at ?? null,
  };
}

export function toClientDetail(db: Db, client: Client, now: Date): ClientDetail {
  const summary = toClientSummary(db, client, now);
  let value: number;
  let paid: number;
  if (client.kind === "buyer") {
    // What their units went for, and what's been received against them.
    const held = db.units.filter((unit) => unit.client?.id === client.id);
    value = sum(held.map((unit) => unit.sale?.price ?? unit.lease?.rent ?? 0));
    paid = sum(held.map((unit) => unit.sale?.paid ?? unit.reservation?.fee ?? 0));
  } else {
    // The contract sums of their projects, and every payment on their invoices.
    value = sum(
      db.projects
        .filter((project) => project.client?.id === client.id)
        .map((project) => project.budget),
    );
    paid = sum(
      db.invoices
        .filter((invoice) => invoice.client.id === client.id)
        .flatMap((invoice) => invoice.payments.map((payment) => payment.amount)),
    );
  }
  return { ...summary, value, paid, activity: timeline(db, client) };
}

/**
 * A lead's stage follows its unit: once the unit's sold to the lead's client
 * it's won and leaves the pipeline (null); if the hold lapsed or was
 * released, it's back to an offer.
 */
export function leadStage(db: Db, lead: LeadRecord): Lead["stage"] | null {
  if (lead.stage !== "reserved" || !lead.unit) return lead.stage;
  const unit = db.units.find((entry) => entry.id === lead.unit?.id);
  if (unit?.status === "sold" && unit.client?.id === lead.client?.id) return null;
  if (unit?.status === "reserved" && unit.client?.id === lead.client?.id) return "reserved";
  return "offer";
}
