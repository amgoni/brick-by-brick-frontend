import type {
  IssueSeverity,
  Page,
  ProgressUpdate,
  Project,
  ProjectDetail,
  ProjectIssue,
  ProjectStatus,
  ProjectType,
  Ref,
  ScheduleHealth,
  SiteReport,
  Subcontractor,
  VariationOrder,
} from "@/lib/api/types";
import { attachmentsOf, fileUploads, readUploadIds } from "../files";
import { lastReportAt, progressOf, standing } from "../progress";
import {
  created,
  enumParam,
  HttpError,
  intParam,
  invalid,
  isAmount,
  isISODate,
  isRecord,
  optionalText,
  requiredText,
  type Router,
} from "../router";
import type { Db, ProgressRecord, ProjectRecord, SiteReportRecord } from "../seed";
import { lagosDay } from "../time";

const STATUSES = [
  "planning",
  "active",
  "on_hold",
  "completed",
] as const satisfies readonly ProjectStatus[];

const SEVERITY_ORDER: Record<IssueSeverity, number> = { high: 0, medium: 1, low: 2 };
const SEVERITIES = Object.keys(SEVERITY_ORDER) as IssueSeverity[];
const TYPES: ProjectType[] = ["residential", "mixed_use", "retail", "commercial", "fit_out"];
const HEALTH = ["on_track", "at_risk", "delayed"] as const satisfies readonly ScheduleHealth[];

const me = (db: Db): Ref => ({ id: db.currentUser.id, name: db.currentUser.name });

/** Someone in the company, by id, as a reference; a 400 if there's no such person. */
function person(db: Db, id: unknown, what: string): Ref {
  const found = db.people.find((entry) => entry.id === id) ?? invalid(`Choose ${what}.`);
  return { id: found.id, name: found.name };
}

/**
 * Reads and checks a new project. The form checks the same first; the server
 * checks again, including what only it can see: whether the code is taken.
 */
function readProject(db: Db, body: unknown) {
  if (!isRecord(body)) invalid("Send the project as a JSON object.");
  const name = requiredText(body.name, "the project's name", 80);
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z]{3}$/.test(code)) invalid("The code is three letters, like LPR.");
  const taken = db.projects.find((entry) => entry.code === code);
  if (taken) throw new HttpError(409, "code_taken", `${code} is ${taken.name}'s code.`);
  if (!TYPES.includes(body.type as ProjectType)) invalid("Choose what kind of project it is.");

  let client: Ref | null = null;
  if (body.clientId !== undefined) {
    const found =
      db.clients.find((entry) => entry.id === body.clientId) ??
      invalid("Choose a client from the list.");
    client = { id: found.id, name: found.name };
  }

  if (!isAmount(body.budget) || body.budget <= 0) invalid("Enter the budget.");
  if (!isISODate(body.startDate)) invalid("Start date must be a date, like 2026-12-01.");
  if (!isISODate(body.targetDate)) invalid("Target date must be a date, like 2027-12-01.");
  if (body.targetDate <= body.startDate) invalid("The target date comes after the start.");

  return {
    name,
    code,
    type: body.type as ProjectType,
    client,
    area: requiredText(body.area, "the area", 60),
    city: requiredText(body.city, "the city", 40),
    address: requiredText(body.address, "the site address", 160),
    scope: requiredText(body.scope, "what's being built", 160),
    contractType: requiredText(body.contractType, "the contract type", 80),
    budget: Math.round(body.budget * 100) / 100,
    startDate: body.startDate,
    targetDate: body.targetDate,
    manager: person(db, body.managerId, "who manages it"),
  };
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The project, or a 404 for the whole request. */
function findProject(db: Db, id: string | undefined): ProjectRecord {
  const project = db.projects.find((candidate) => candidate.id === id);
  if (!project) throw new HttpError(404, "not_found", "There's no project with that id.");
  return project;
}

/**
 * What a list sends for each project: the fields every row needs and none
 * that only the project's own page uses. Picked out one by one, so a field
 * added to the record doesn't leak into lists by accident.
 */
function toListItem(db: Db, project: ProjectRecord): Project {
  return {
    id: project.id,
    code: project.code,
    name: project.name,
    type: project.type,
    area: project.area,
    city: project.city,
    client: project.client,
    status: project.status,
    ...standing(db, project),
    budget: project.budget,
    spent: project.spent,
    billed: project.billed,
    startDate: project.startDate,
    targetDate: project.targetDate,
    pausedDate: project.pausedDate,
    completedDate: project.completedDate,
    manager: project.manager,
    lastReportAt: lastReportAt(db, project.id),
  };
}

/** The record plus what's worked out from elsewhere. */
function toDetail(db: Db, project: ProjectRecord): ProjectDetail {
  const lines = db.budgets[project.id] ?? [];
  return {
    ...project,
    ...standing(db, project),
    lastReportAt: lastReportAt(db, project.id),
    committed: Math.max(project.spent, sum(lines.map((line) => line.committed))),
  };
}

function toProgressUpdate(db: Db, update: ProgressRecord): ProgressUpdate {
  const project = db.projects.find((entry) => entry.id === update.projectId)!;
  const stage = db.progressStages.find((entry) => entry.id === update.stageId)!;
  return {
    id: update.id,
    project: { id: project.id, name: project.name },
    stage: { id: stage.id, name: stage.name },
    health: update.health,
    progress: progressOf(db.progressStages, update),
    note: update.note,
    attachments: attachmentsOf(db, "progress_update", update.id),
    author: update.author,
    createdAt: update.createdAt,
  };
}

function toSiteReport(db: Db, report: SiteReportRecord): SiteReport {
  return { ...report, attachments: attachmentsOf(db, "site_report", report.id) };
}

/**
 * Approving or rejecting is a one-way move out of "pending", so each is its
 * own action (POST …/approve) rather than a PATCH that could set any status.
 * Deciding twice is a 409 Conflict: the request is fine, but the order has
 * moved on since the screen showed it.
 */
function decide(
  db: Db,
  id: string | undefined,
  status: "approved" | "rejected",
  now: Date,
): VariationOrder {
  const order = db.variationOrders.find((candidate) => candidate.id === id);
  if (!order) throw new HttpError(404, "not_found", "There's no variation order with that id.");
  if (order.status !== "pending") {
    throw new HttpError(409, "already_decided", `${order.code} has already been ${order.status}.`);
  }
  order.status = status;
  order.decidedBy = { id: db.currentUser.id, name: db.currentUser.name };
  order.decidedAt = now.toISOString();
  return order;
}

export function registerProjectRoutes(router: Router) {
  router.get("/projects", ({ db, query }) => {
    const status = enumParam(query, "status", STATUSES);
    return db.projects
      .filter((project) => !status || project.status === status)
      .map((project) => toListItem(db, project));
  });

  router.get("/projects/:id", ({ db, params }) => toDetail(db, findProject(db, params.id)));

  // The same stages for every project, in the order a building goes up.
  router.get("/progress-stages", ({ db }) => db.progressStages);

  // How the project got where it is, newest first.
  router.get("/projects/:id/progress", ({ db, params }) => {
    const project = findProject(db, params.id);
    return db.progressUpdates
      .filter((update) => update.projectId === project.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((update) => toProgressUpdate(db, update));
  });

  /*
   * The project lead moving the site on: the stage it's at, how it's doing,
   * and a note. The server works out the progress from the stage. The first
   * update on a project in planning means work has started, so it goes
   * active; reaching Handover completes it.
   */
  router.post("/projects/:id/progress", ({ db, params, body, now }) => {
    const project = findProject(db, params.id);
    if (project.status === "completed") {
      throw new HttpError(409, "completed", `${project.name} has been handed over.`);
    }
    if (!isRecord(body)) invalid("Send the update as a JSON object.");
    const stage =
      db.progressStages.find((entry) => entry.id === body.stageId) ??
      invalid("Choose the stage the site is at.");
    if (!HEALTH.includes(body.health as ScheduleHealth)) invalid("Say how the site is doing.");
    const note = optionalText(body.note, "The note", 1000);
    const ids = readUploadIds(db, body.uploadIds);

    db.sequences.progress += 1;
    const update: ProgressRecord = {
      id: `upd_${String(db.sequences.progress).padStart(3, "0")}`,
      projectId: project.id,
      stageId: stage.id,
      health: body.health as ScheduleHealth,
      note,
      author: me(db),
      createdAt: now.toISOString(),
    };
    db.progressUpdates.push(update);
    fileUploads(
      db,
      ids,
      { type: "project", id: project.id },
      { kind: "progress_update", id: update.id },
      now,
    );
    if (project.status === "planning") project.status = "active";
    if (stage === db.progressStages.at(-1)) {
      project.status = "completed";
      project.completedDate = lagosDay(now);
      project.pausedDate = null;
    }
    return created(toProgressUpdate(db, update), `/projects/${project.id}/progress`);
  });

  // Open issues, most severe first, then newest.
  router.get("/projects/:id/issues", ({ db, params }) => {
    const project = findProject(db, params.id);
    return [...(db.issues[project.id] ?? [])].sort(
      (a, b) =>
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
        b.raisedAt.localeCompare(a.raisedAt),
    );
  });

  router.get("/projects/:id/budget", ({ db, params }) => {
    const project = findProject(db, params.id);
    return db.budgets[project.id] ?? [];
  });

  router.get("/projects/:id/team", ({ db, params }) => {
    const project = findProject(db, params.id);
    return db.teams[project.id] ?? { members: [], subcontractors: [] };
  });

  /*
   * Newest first, a page at a time: a site reports most days for years.
   * Across every project, or one's (projectId). `cursor` is the
   * `nextCursor` of the page before.
   */
  router.get("/site-reports", ({ db, query }): Page<SiteReport> => {
    const projectId = query.get("projectId");
    const limit = intParam(query, "limit", { fallback: 10, min: 1, max: 50 });
    const cursor = query.get("cursor");
    const all = db.siteReports
      .filter((report) => !projectId || report.project.id === projectId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt) || b.id.localeCompare(a.id));
    // The cursor is the id of the last report sent; the next page starts after it.
    const start = cursor ? all.findIndex((report) => report.id === cursor) + 1 : 0;
    if (cursor && start === 0) {
      invalid("That cursor isn't one this server gave out. Start again without it.");
    }
    const items = all.slice(start, start + limit);
    const more = start + items.length < all.length;
    return {
      items: items.map((report) => toSiteReport(db, report)),
      total: all.length,
      nextCursor: more ? (items.at(-1)?.id ?? null) : null,
    };
  });

  // Newest first.
  router.get("/variation-orders", ({ db, query }) => {
    const projectId = query.get("projectId");
    return db.variationOrders
      .filter((order) => !projectId || order.project.id === projectId)
      .sort((a, b) => b.raisedAt.localeCompare(a.raisedAt));
  });

  router.post("/variation-orders/:id/approve", ({ db, params, now }) =>
    decide(db, params.id, "approved", now),
  );

  router.post("/variation-orders/:id/reject", ({ db, params, now }) =>
    decide(db, params.id, "rejected", now),
  );

  /*
   * A new project starts in planning: nothing spent or billed, no budget
   * lines until they're drawn up, no progress until its first update, and
   * its manager the only one on the team.
   */
  router.post("/projects", ({ db, body }) => {
    const fields = readProject(db, body);
    const id = `prj_${fields.code.toLowerCase()}`;
    const project: ProjectRecord = {
      id,
      ...fields,
      status: "planning",
      spent: 0,
      billed: 0,
      pausedDate: null,
      completedDate: null,
      permitNumber: null,
      siteEngineer: null,
      store: null,
    };
    db.projects.push(project);
    db.budgets[id] = [];
    db.issues[id] = [];
    db.teams[id] = {
      members: [{ person: fields.manager, role: "Project manager", leads: null }],
      subcontractors: [],
    };
    return created(toDetail(db, project), `/projects/${id}`);
  });

  // The site's details, replaced whole: what's left out is cleared.
  router.put("/projects/:id/site", ({ db, params, body }) => {
    const project = findProject(db, params.id);
    if (!isRecord(body)) invalid("Send the site details as a JSON object.");
    project.address = requiredText(body.address, "the site address", 160);
    project.scope = requiredText(body.scope, "what's being built", 160);
    project.contractType = requiredText(body.contractType, "the contract type", 80);
    project.permitNumber = optionalText(body.permitNumber, "The permit number", 40);
    project.siteEngineer =
      body.siteEngineerId === undefined ? null : person(db, body.siteEngineerId, "a site engineer");
    return toDetail(db, project);
  });

  router.post("/projects/:id/issues", ({ db, params, body, now }) => {
    const project = findProject(db, params.id);
    if (!isRecord(body)) invalid("Send the issue as a JSON object.");
    if (!SEVERITIES.includes(body.severity as IssueSeverity)) invalid("Choose how serious it is.");
    const list = (db.issues[project.id] ??= []);
    const issue: ProjectIssue = {
      id: `iss_${project.code.toLowerCase()}_${Date.now().toString(36)}`,
      severity: body.severity as IssueSeverity,
      title: requiredText(body.title, "what's wrong", 120),
      description: optionalText(body.description, "The detail", 500),
      assignee:
        body.assigneeId === undefined ? null : person(db, body.assigneeId, "who deals with it"),
      raisedAt: now.toISOString(),
    };
    list.push(issue);
    return created(issue, `/projects/${project.id}/issues/${issue.id}`);
  });

  // Resolved issues leave the open list. (Their history arrives with the real database.)
  router.post("/projects/:id/issues/:issueId/resolve", ({ db, params }) => {
    const project = findProject(db, params.id);
    const list = db.issues[project.id] ?? [];
    const index = list.findIndex((entry) => entry.id === params.issueId);
    if (index === -1) throw new HttpError(404, "not_found", "There's no open issue with that id.");
    list.splice(index, 1);
  });

  /*
   * A subcontractor on a project is a supplier filed under "Subcontractor",
   * engaged for a trade at a contract value. Once per project.
   */
  router.post("/projects/:id/subcontractors", ({ db, params, body }) => {
    const project = findProject(db, params.id);
    if (!isRecord(body)) invalid("Send the subcontractor as a JSON object.");
    const supplier =
      db.suppliers.find(
        (entry) => entry.id === body.supplierId && entry.category === "Subcontractor",
      ) ?? invalid("Choose a subcontractor from the list.");
    if (supplier.status === "blocked") {
      throw new HttpError(
        409,
        "supplier_blocked",
        `${supplier.name} is blocked, so it can't be engaged.`,
      );
    }
    const team = (db.teams[project.id] ??= { members: [], subcontractors: [] });
    if (team.subcontractors.some((entry) => entry.name === supplier.name)) {
      throw new HttpError(
        409,
        "already_engaged",
        `${supplier.name} is already on ${project.name}.`,
      );
    }
    if (!isAmount(body.contractValue) || body.contractValue <= 0)
      invalid("Enter the contract value.");
    const subcontractor: Subcontractor = {
      id: `sub_${project.code.toLowerCase()}_${supplier.id.slice(4)}`,
      name: supplier.name,
      trade: requiredText(body.trade, "their trade", 60),
      contractValue: Math.round(body.contractValue * 100) / 100,
    };
    team.subcontractors.push(subcontractor);
    return created(subcontractor, `/projects/${project.id}/team`);
  });

  /*
   * A report from site: a few words, some photos or documents, or both, as
   * quick as a WhatsApp message. Its files are filed under the project.
   */
  router.post("/site-reports", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the report as a JSON object.");
    const project =
      db.projects.find((entry) => entry.id === body.projectId) ?? invalid("Choose a site.");
    if (project.status === "completed") {
      throw new HttpError(409, "completed", `${project.name} has been handed over.`);
    }
    const text = optionalText(body.body, "The report", 2000) ?? "";
    const ids = readUploadIds(db, body.uploadIds);
    if (!text && ids.length === 0) invalid("Write what happened or attach a photo.");

    db.sequences.siteReport += 1;
    const report: SiteReportRecord = {
      id: `rep_${String(db.sequences.siteReport).padStart(3, "0")}`,
      project: { id: project.id, name: project.name },
      author: me(db),
      submittedAt: now.toISOString(),
      body: text,
    };
    db.siteReports.push(report);
    fileUploads(
      db,
      ids,
      { type: "project", id: project.id },
      { kind: "site_report", id: report.id },
      now,
    );
    return created(toSiteReport(db, report), `/site-reports/${report.id}`);
  });
}
