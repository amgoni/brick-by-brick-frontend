import type { ApprovalKind, AttentionItem, DashboardSummary } from "@/lib/api/types";
import { balanceOf, dueOn } from "../invoicing";
import { lastReportAt, standing } from "../progress";
import type { Router } from "../router";
import type { Db } from "../seed";
import { lagosDay } from "../time";

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** A site nobody has reported from in this many days needs a nudge. */
const QUIET_AFTER_DAYS = 3;

/**
 * What's waiting for a decision, counted from the records themselves, so
 * approving one anywhere in the app takes it off the count everywhere.
 */
export function pendingApprovals(db: Db): Record<ApprovalKind, number> {
  return {
    material_request: db.materialRequests.filter((request) => request.status === "pending").length,
    purchase_order: db.purchaseOrders.filter((order) => order.status === "awaiting_approval")
      .length,
    variation_order: db.variationOrders.filter((order) => order.status === "pending").length,
  };
}

export function registerDashboardRoutes(router: Router) {
  router.get("/dashboard/summary", ({ db, now }): DashboardSummary => {
    const today = lagosDay(now);
    const active = db.projects.filter((project) => project.status === "active");

    const open = db.invoices.filter((invoice) => balanceOf(invoice) > 0);
    // ISO dates compare correctly as strings: "2026-10-14" < "2026-10-27".
    const overdue = open.filter((invoice) => dueOn(invoice) < today);

    const attention: AttentionItem[] = [];

    // The quietest active site: reports are what the dashboard runs on.
    const cutoff = new Date(now.getTime() - QUIET_AFTER_DAYS * 86_400_000).toISOString();
    const quiet = active
      .map((project) => ({ project, last: lastReportAt(db, project.id) }))
      .filter(({ last }) => last === null || last < cutoff)
      .sort((a, b) => (a.last ?? "").localeCompare(b.last ?? ""));
    const quietest = quiet[0];
    if (quietest) {
      attention.push({
        kind: "quiet_site",
        id: `quiet_site:${quietest.project.id}`,
        project: { id: quietest.project.id, name: quietest.project.name },
        lastReportAt: quietest.last,
        othersQuiet: quiet.length - 1,
      });
    }

    const low = db.stock
      .filter((level) => level.quantity < level.reorderLevel)
      .sort((a, b) => a.quantity / a.reorderLevel - b.quantity / b.reorderLevel);
    const lowest = low[0];
    const lowItem = lowest && db.stockItems.find((entry) => entry.id === lowest.itemId);
    if (lowest && lowItem) {
      attention.push({
        kind: "low_stock",
        id: `low_stock:${lowest.id}`,
        item: { id: lowItem.id, name: lowItem.name, unit: lowItem.unit },
        location: lowest.location,
        quantity: lowest.quantity,
        reorderLevel: lowest.reorderLevel,
        othersLow: low.length - 1,
      });
    }

    // The one with the most money at stake.
    const worst = [...overdue].sort((a, b) => balanceOf(b) - balanceOf(a))[0];
    if (worst) {
      attention.push({
        kind: "overdue_invoice",
        id: `overdue_invoice:${worst.id}`,
        invoice: { id: worst.id, number: worst.number },
        client: worst.client,
        balance: balanceOf(worst),
        dueDate: dueOn(worst),
      });
    }

    return {
      sites: {
        active: active.length,
        behindSchedule: active.filter((project) => standing(db, project).health !== "on_track")
          .length,
      },
      contracts: {
        inProgress: sum(active.map((project) => project.budget)),
        billed: sum(active.map((project) => project.billed)),
      },
      receivables: {
        outstanding: sum(open.map(balanceOf)),
        overdue: sum(overdue.map(balanceOf)),
        overdueInvoices: overdue.length,
      },
      attention,
      approvals: pendingApprovals(db),
    };
  });
}
