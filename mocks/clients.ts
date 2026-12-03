import type { Client, ClientDetail, ClientSummary } from "@/lib/api/types";
import { balanceOf, invoiceStatus } from "./invoicing";
import type { Db } from "./seed";
import { lagosDay } from "./time";

/*
 * How the server presents clients. Everything but who they are is worked out
 * from other records: the projects built for them, and what they owe and
 * have paid on their invoices.
 */

const kobo = (amount: number) => Math.round(amount * 100);
const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + kobo(amount), 0) / 100;

export function toClientSummary(db: Db, client: Client, now: Date): ClientSummary {
  const today = lagosDay(now);
  const invoices = db.invoices.filter(
    (invoice) => invoice.client.id === client.id && invoice.state === "issued",
  );
  return {
    ...client,
    projects: db.projects
      .filter((project) => project.client?.id === client.id)
      .map((project) => ({ id: project.id, name: project.name })),
    outstanding: sum(invoices.map(balanceOf)),
    overdue: sum(
      invoices.filter((invoice) => invoiceStatus(invoice, today) === "overdue").map(balanceOf),
    ),
  };
}

export function toClientDetail(db: Db, client: Client, now: Date): ClientDetail {
  return {
    ...toClientSummary(db, client, now),
    // The contract sums of their projects, and every payment on their invoices.
    value: sum(
      db.projects
        .filter((project) => project.client?.id === client.id)
        .map((project) => project.budget),
    ),
    paid: sum(
      db.invoices
        .filter((invoice) => invoice.client.id === client.id)
        .flatMap((invoice) => invoice.payments.map((payment) => payment.amount)),
    ),
  };
}
