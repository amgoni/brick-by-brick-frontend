import type {
  ApprovalItem,
  ApprovalQueue,
  FieldToday,
  MaterialRequest,
  Ref,
} from "@/lib/api/types";
import { me } from "../purchasing";
import {
  created,
  HttpError,
  invalid,
  isAmount,
  isISODate,
  isRecord,
  optionalText,
  requiredText,
  type Router,
} from "../router";
import type { Db } from "../seed";
import { toTimesheet } from "../staff";
import { lagosDay } from "../time";

/*
 * The field app: one site's morning for whoever's signed in, their clock-in,
 * the site's plan, and everything waiting for their decision, from every
 * module, in one queue. Decisions go to each module's own endpoint.
 */

/** Sites someone can work from in the field: projects under way or about to start. */
const fieldSites = (db: Db): Ref[] =>
  db.projects
    .filter((project) => project.status === "active" || project.status === "planning")
    .map((project) => ({ id: project.id, name: project.name }));

function findSite(db: Db, id: unknown): Ref {
  return (
    fieldSites(db).find((site) => site.id === id) ?? invalid("Choose a site that's under way.")
  );
}

/** The signed-in user's latest clock-in today. */
const myClockIn = (db: Db) =>
  [...db.clockIns].reverse().find((entry) => entry.personId === db.currentUser.id) ?? null;

function approvalQueue(db: Db): ApprovalItem[] {
  const item = (fields: ApprovalItem) => fields;
  const stockItem = (id: string) => db.stockItems.find((entry) => entry.id === id);
  return [
    ...db.documents
      .filter((document) => document.status === "in_review")
      .map((document) => {
        const folder = db.folders.find((entry) => entry.id === document.folderId);
        const project = db.projects.find((entry) => entry.id === folder?.projectId);
        const current = document.versions[0]!;
        return item({
          kind: "drawing",
          id: document.id,
          ref: `${document.code}${current.revision ? ` · ${current.revision}` : ""}`,
          title: document.name,
          from: current.uploadedBy,
          submittedAt: current.uploadedAt,
          detail: folder?.name ?? null,
          amount: null,
          site: project ? { id: project.id, name: project.name } : null,
        });
      }),
    ...db.materialRequests
      .filter((request) => request.status === "pending")
      .map((request) =>
        item({
          kind: "material_request",
          id: request.id,
          ref: request.code,
          title: `${request.item.name} × ${request.quantity} ${request.item.unit}`,
          from: request.requestedBy.name,
          submittedAt: request.requestedAt,
          detail: request.note,
          amount:
            Math.round(request.quantity * (stockItem(request.item.id)?.unitCost ?? 0) * 100) / 100,
          site: request.project,
        }),
      ),
    ...db.timesheets
      .filter((sheet) => sheet.status === "pending")
      .map(toTimesheet)
      .map((sheet) =>
        item({
          kind: "timesheet",
          id: sheet.id,
          ref: `Week of ${sheet.weekOf}`,
          title: sheet.title,
          from: sheet.submittedBy.name,
          submittedAt: sheet.submittedAt,
          detail: `${sheet.regularHours} h + ${sheet.overtimeHours} h overtime`,
          amount: sheet.labourCost,
          site: sheet.site,
        }),
      ),
    ...db.purchaseOrders
      .filter((order) => order.status === "awaiting_approval")
      .map((order) =>
        item({
          kind: "purchase_order",
          id: order.id,
          ref: order.code,
          title: order.supplier.name,
          from: order.raisedBy.name,
          submittedAt: order.raisedAt,
          detail: order.lines.map((line) => `${line.item.name} × ${line.quantity}`).join(", "),
          amount: order.total,
          site: order.deliverTo,
        }),
      ),
    ...db.variationOrders
      .filter((order) => order.status === "pending")
      .map((order) =>
        item({
          kind: "variation_order",
          id: order.id,
          ref: order.code,
          title: order.title,
          from: order.raisedBy.name,
          submittedAt: order.raisedAt,
          detail: order.timeImpactDays
            ? `Adds ${order.timeImpactDays} days to the programme`
            : null,
          amount: order.amount,
          site: order.project,
        }),
      ),
  ].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
}

export function registerFieldRoutes(router: Router) {
  router.get("/field/today", ({ db, query, now }): FieldToday => {
    const sites = fieldSites(db);
    const site = sites.find((entry) => entry.id === query.get("siteId")) ?? sites[0];
    if (!site) throw new HttpError(404, "not_found", "There are no sites under way.");
    const project = db.projects.find((entry) => entry.id === site.id)!;
    const today = lagosDay(now);
    const reports = db.siteReports
      .filter(
        (report) =>
          report.project.id === site.id && lagosDay(new Date(report.submittedAt)) === today,
      )
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    const clock = myClockIn(db);
    const queue = approvalQueue(db);
    const count = (...kinds: ApprovalItem["kind"][]) =>
      queue.filter((entry) => kinds.includes(entry.kind)).length;
    const store = db.locations.find((location) => location.project?.id === site.id);

    return {
      site,
      sites,
      clock: {
        site: clock ? { id: clock.workplace.id, name: clock.workplace.name } : null,
        inAt: clock?.at ?? null,
        outAt: clock?.outAt ?? null,
      },
      stats: {
        onSite: db.clockIns
          .filter((entry) => entry.workplace.id === site.id && !entry.outAt)
          .reduce((sum, entry) => sum + entry.headcount, 0),
        rostered: project.crew?.rostered ?? 0,
        hoursLost: reports[0]?.hoursLost ?? null,
        openIssues: (db.issues[site.id] ?? []).length,
      },
      plan: db.fieldPlans[site.id] ?? [],
      approvals: {
        drawings: count("drawing"),
        materials: count("material_request"),
        timesheets: count("timesheet"),
        orders: count("purchase_order", "variation_order"),
      },
      deliveries: db.purchaseOrders
        .filter(
          (order) =>
            store &&
            order.deliverTo.id === store.id &&
            (order.status === "ordered" || order.status === "part_delivered"),
        )
        .sort((a, b) => (a.expectedDelivery ?? "9").localeCompare(b.expectedDelivery ?? "9"))
        .map((order) => ({
          id: order.id,
          code: order.code,
          supplier: order.supplier.name,
          summary: order.lines.map((line) => `${line.item.name} × ${line.quantity}`).join(", "),
          expectedOn: order.expectedDelivery,
        })),
    };
  });

  /*
   * Clocking in at a site, or out. The field app checks the phone is inside
   * the site boundary first (when Settings asks for it); the mock trusts it.
   */
  router.post("/field/clock", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send { siteId }.");
    const clock = myClockIn(db);
    if (clock && !clock.outAt) {
      clock.outAt = now.toISOString();
      return {
        site: { id: clock.workplace.id, name: clock.workplace.name },
        inAt: clock.at,
        outAt: clock.outAt,
      };
    }
    const site = findSite(db, body.siteId);
    db.clockIns.push({
      id: `clk_${now.getTime().toString(36)}`,
      name: db.currentUser.name,
      personId: db.currentUser.id,
      headcount: 1,
      workplace: { kind: "project", id: site.id, name: site.name },
      at: now.toISOString(),
      method: "app",
      outAt: null,
    });
    return { site, inAt: now.toISOString(), outAt: null };
  });

  router.post("/field/plan", ({ db, body }) => {
    if (!isRecord(body)) invalid("Send the task as a JSON object.");
    const site = findSite(db, body.siteId);
    const task = {
      id: `tsk_${Date.now().toString(36)}`,
      label: requiredText(body.label, "the task", 120),
      when: optionalText(body.when, "When", 20),
      done: false,
    };
    (db.fieldPlans[site.id] ??= []).push(task);
    return created(task, `/field/today?siteId=${site.id}`);
  });

  router.post("/field/plan/:id/toggle", ({ db, params }) => {
    const task = Object.values(db.fieldPlans)
      .flat()
      .find((entry) => entry.id === params.id);
    if (!task) throw new HttpError(404, "not_found", "There's no task with that id.");
    task.done = !task.done;
    return task;
  });

  router.get("/approvals", ({ db }): ApprovalQueue => {
    const user = db.users.find((entry) => entry.personId === db.currentUser.id);
    const role = db.roles.find((entry) => entry.id === user?.roleId);
    return { limit: role?.approvalLimit ?? null, items: approvalQueue(db) };
  });

  /*
   * Stock asked for from site, waiting for the project manager. The server
   * numbers it after the last one (MR-0413).
   */
  router.post("/material-requests", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the request as a JSON object.");
    const site = findSite(db, body.projectId);
    const item =
      db.stockItems.find((entry) => entry.id === body.itemId) ?? invalid("Choose an item.");
    if (!isAmount(body.quantity) || body.quantity <= 0) invalid(`Enter how many ${item.unit}.`);
    if (!isISODate(body.neededBy) || body.neededBy < lagosDay(now))
      invalid("It's needed today or later.");
    const last = Math.max(
      0,
      ...db.materialRequests.map((request) => Number(request.code.slice(3))),
    );
    const number = String(last + 1).padStart(4, "0");
    const request: MaterialRequest = {
      id: `mr_${number}`,
      code: `MR-${number}`,
      item: { id: item.id, name: item.name, unit: item.unit },
      quantity: Math.round(body.quantity * 100) / 100,
      note: optionalText(body.note, "The note", 200),
      project: site,
      requestedBy: me(db),
      requestedAt: now.toISOString(),
      neededBy: body.neededBy,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      transfer: null,
    };
    db.materialRequests.push(request);
    return created(request, `/material-requests/${request.id}`);
  });
}
