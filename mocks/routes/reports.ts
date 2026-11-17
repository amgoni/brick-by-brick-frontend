import type {
  AgingBucket,
  BudgetVsActualReport,
  LabourCostReport,
  ReceivablesAgingReport,
  ReportInfo,
  ReportKey,
  SalesReport,
  StockValuationReport,
} from "@/lib/api/types";
import { balanceOf, dueOn } from "../invoicing";
import { toDevelopment } from "../properties";
import { HttpError, intParam, invalid, isRecord, type Router } from "../router";
import type { Db } from "../seed";
import { OVERTIME_RATE } from "../staff";
import { dayDiff, lagosDay } from "../time";

/*
 * Reports are worked out from the other modules' records when they're asked
 * for, so they're never out of date. The real backend will do the same in
 * SQL (GROUP BY), which is the interesting part.
 */

const CATALOGUE: Omit<ReportInfo, "schedule">[] = [
  {
    key: "budget-vs-actual",
    name: "Budget vs actual",
    description: "Spend against progress",
    group: "Projects",
  },
  {
    key: "receivables-aging",
    name: "Receivables aging",
    description: "What clients owe, by age",
    group: "Finance",
  },
  {
    key: "stock-valuation",
    name: "Stock valuation",
    description: "Value held at each store",
    group: "Operations",
  },
  {
    key: "labour-cost",
    name: "Labour cost by site",
    description: "Regular and overtime",
    group: "Operations",
  },
  {
    key: "sales",
    name: "Sales by development",
    description: "Units and value sold",
    group: "Sales",
  },
];

const kobo = (amount: number) => Math.round(amount * 100);
const naira = (kobos: number) => kobos / 100;

function toInfo(db: Db, report: Omit<ReportInfo, "schedule">): ReportInfo {
  return {
    ...report,
    schedule: db.reportSchedules.includes(report.key) ? { weekday: "monday", time: "07:00" } : null,
  };
}

function bucketOf(daysOverdue: number): AgingBucket {
  if (daysOverdue <= 0) return "current";
  if (daysOverdue <= 30) return "1-30";
  if (daysOverdue <= 60) return "31-60";
  if (daysOverdue <= 90) return "61-90";
  return "90+";
}

export function registerReportRoutes(router: Router) {
  router.get("/reports/cash-flow", ({ db, query }) => {
    const months = intParam(query, "months", { fallback: 12, min: 1, max: 12 });
    return db.cashFlow.slice(-months);
  });

  router.get("/reports", ({ db }) => CATALOGUE.map((report) => toInfo(db, report)));

  /*
   * Emailing a report on Monday mornings, to whoever's signed in. The mock
   * keeps the choice; the backend will send them.
   */
  router.put("/reports/:key/schedule", ({ db, params, body }) => {
    const report = CATALOGUE.find((entry) => entry.key === params.key);
    if (!report) throw new HttpError(404, "not_found", "There's no report with that name.");
    if (!isRecord(body) || typeof body.enabled !== "boolean")
      invalid("Send { enabled: true } or false.");
    const key = report.key as ReportKey;
    db.reportSchedules = db.reportSchedules.filter((entry) => entry !== key);
    if (body.enabled) db.reportSchedules.push(key);
    return toInfo(db, report);
  });

  router.get("/reports/budget-vs-actual", ({ db, now }): BudgetVsActualReport => ({
    asOf: now.toISOString(),
    rows: db.projects
      .filter((project) => project.status === "active")
      .map((project) => ({
        project: { id: project.id, name: project.name },
        budget: project.budget,
        spent: project.spent,
        progress: project.progress,
      })),
  }));

  router.get("/reports/receivables-aging", ({ db, now }): ReceivablesAgingReport => {
    const today = lagosDay(now);
    const byClient = new Map<string, ReceivablesAgingReport["rows"][number]>();
    for (const invoice of db.invoices) {
      if (invoice.state !== "issued") continue;
      const balance = balanceOf(invoice);
      if (balance <= 0) continue;
      const row = byClient.get(invoice.client.id) ?? {
        client: invoice.client,
        amounts: { current: 0, "1-30": 0, "31-60": 0, "61-90": 0, "90+": 0 },
        invoices: 0,
      };
      const bucket = bucketOf(dayDiff(dueOn(invoice), today));
      row.amounts[bucket] = naira(kobo(row.amounts[bucket]) + kobo(balance));
      row.invoices += 1;
      byClient.set(invoice.client.id, row);
    }
    const total = (row: ReceivablesAgingReport["rows"][number]) =>
      Object.values(row.amounts).reduce((sum, amount) => sum + amount, 0);
    return {
      asOf: now.toISOString(),
      rows: [...byClient.values()].sort((a, b) => total(b) - total(a)),
    };
  });

  router.get("/reports/stock-valuation", ({ db, now }): StockValuationReport => {
    const rows = db.locations.map((location) => {
      const levels = db.stock.filter((level) => level.location.id === location.id);
      const value = levels.reduce((sum, level) => {
        const item = db.stockItems.find((entry) => entry.id === level.itemId);
        return sum + kobo(level.quantity * (item?.unitCost ?? 0));
      }, 0);
      return {
        location: { id: location.id, name: location.name },
        lines: levels.length,
        value: naira(value),
        lowLines: levels.filter((level) => level.quantity < level.reorderLevel).length,
      };
    });
    return {
      asOf: now.toISOString(),
      rows: rows.filter((row) => row.lines > 0).sort((a, b) => b.value - a.value),
    };
  });

  router.get("/reports/labour-cost", ({ db, now }): LabourCostReport => {
    const weekOf = [...db.timesheets].sort((a, b) => b.weekOf.localeCompare(a.weekOf))[0]?.weekOf;
    const week = db.timesheets.filter((sheet) => sheet.weekOf === weekOf);
    const sites = new Map<string, LabourCostReport["rows"][number]>();
    for (const sheet of week) {
      const project = db.projects.find((entry) => entry.id === sheet.site.id);
      const row = sites.get(sheet.site.id) ?? {
        site: sheet.site,
        rostered: project?.crew?.rostered ?? 0,
        regular: 0,
        overtime: 0,
        timesheets: 0,
      };
      row.regular = naira(kobo(row.regular) + kobo(sheet.hourlyRate * sheet.regularHours));
      row.overtime = naira(
        kobo(row.overtime) + kobo(sheet.hourlyRate * OVERTIME_RATE * sheet.overtimeHours),
      );
      row.timesheets += 1;
      sites.set(sheet.site.id, row);
    }
    return {
      asOf: now.toISOString(),
      weekOf: weekOf ?? null,
      rows: [...sites.values()].sort((a, b) => b.regular + b.overtime - (a.regular + a.overtime)),
    };
  });

  router.get("/reports/sales", ({ db, now }): SalesReport => ({
    asOf: now.toISOString(),
    rows: db.developments.map((development) => {
      const { id, name, units, soldValue } = toDevelopment(db, development);
      return { development: { id, name }, units, soldValue };
    }),
  }));
}
