import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  BudgetLine,
  Decision,
  IssueInput,
  Page,
  ProgressInput,
  ProgressStage,
  ProgressUpdate,
  Project,
  ProjectDetail,
  ProjectInput,
  ProjectIssue,
  ProjectStatus,
  ProjectTeam,
  SiteDetailsInput,
  SiteReport,
  SiteReportInput,
  Subcontractor,
  SubcontractorInput,
  VariationOrder,
} from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

export interface ListProjectsParams {
  status?: ProjectStatus;
}

/** GET /projects?status= */
export function listProjects(params: ListProjectsParams = {}, options?: Options) {
  return apiFetch<Project[]>("/projects", { ...options, query: { ...params } });
}

/** GET /projects/:id → 404 if there's no such project. */
export function getProject(id: string, options?: Options) {
  return apiFetch<ProjectDetail>(`/projects/${encodeURIComponent(id)}`, options);
}

/** GET /progress-stages: in the order a building goes up. */
export function listProgressStages(options?: Options) {
  return apiFetch<ProgressStage[]>("/progress-stages", options);
}

/** GET /projects/:id/progress: newest first. */
export function listProgressUpdates(id: string, options?: Options) {
  return apiFetch<ProgressUpdate[]>(`/projects/${encodeURIComponent(id)}/progress`, options);
}

/**
 * POST /projects/:id/progress → 201 with the update. The first moves a
 * project in planning to active; Handover completes it. 409 once it's handed over.
 */
export function updateProgress(id: string, input: ProgressInput) {
  return apiFetch<ProgressUpdate>(`/projects/${encodeURIComponent(id)}/progress`, {
    method: "POST",
    body: input,
  });
}

/** GET /projects/:id/issues: open ones, most severe first. */
export function listProjectIssues(id: string, options?: Options) {
  return apiFetch<ProjectIssue[]>(`/projects/${encodeURIComponent(id)}/issues`, options);
}

/** GET /projects/:id/budget: by cost code. */
export function getProjectBudget(id: string, options?: Options) {
  return apiFetch<BudgetLine[]>(`/projects/${encodeURIComponent(id)}/budget`, options);
}

/** GET /projects/:id/team */
export function getProjectTeam(id: string, options?: Options) {
  return apiFetch<ProjectTeam>(`/projects/${encodeURIComponent(id)}/team`, options);
}

export interface ListSiteReportsParams {
  projectId?: string;
  limit?: number;
  /** The `nextCursor` of the page before; left out for the first. */
  cursor?: string;
}

/** GET /site-reports?projectId=&limit=&cursor= : a page, newest first. */
export function listSiteReports(params: ListSiteReportsParams = {}, options?: Options) {
  return apiFetch<Page<SiteReport>>("/site-reports", { ...options, query: { ...params } });
}

export interface ListVariationOrdersParams {
  projectId?: string;
}

/** GET /variation-orders?projectId= : newest first. */
export function listVariationOrders(params: ListVariationOrdersParams = {}, options?: Options) {
  return apiFetch<VariationOrder[]>("/variation-orders", { ...options, query: { ...params } });
}

/**
 * POST /variation-orders/:id/approve (or /reject) → the updated order.
 * 409 if someone decided it first.
 */
export function decideVariationOrder(id: string, decision: Decision) {
  return apiFetch<VariationOrder>(`/variation-orders/${encodeURIComponent(id)}/${decision}`, {
    method: "POST",
  });
}

/** POST /projects → 201 with the new project, in planning. 409 if the code is taken. */
export function createProject(input: ProjectInput) {
  return apiFetch<ProjectDetail>("/projects", { method: "POST", body: input });
}

/** PUT /projects/:id/site → the project, with its site details replaced. */
export function updateSiteDetails(id: string, input: SiteDetailsInput) {
  return apiFetch<ProjectDetail>(`/projects/${encodeURIComponent(id)}/site`, {
    method: "PUT",
    body: input,
  });
}

/** POST /projects/:id/issues → 201 with the issue. */
export function logIssue(id: string, input: IssueInput) {
  return apiFetch<ProjectIssue>(`/projects/${encodeURIComponent(id)}/issues`, {
    method: "POST",
    body: input,
  });
}

/** POST /projects/:id/issues/:issueId/resolve → 204; it leaves the open list. */
export function resolveIssue(id: string, issueId: string) {
  return apiFetch<void>(
    `/projects/${encodeURIComponent(id)}/issues/${encodeURIComponent(issueId)}/resolve`,
    { method: "POST" },
  );
}

/** POST /projects/:id/subcontractors → 201. 409 if they're already on the project. */
export function addSubcontractor(id: string, input: SubcontractorInput) {
  return apiFetch<Subcontractor>(`/projects/${encodeURIComponent(id)}/subcontractors`, {
    method: "POST",
    body: input,
  });
}

/** POST /site-reports → 201 with the report. 409 once the project's handed over. */
export function fileSiteReport(input: SiteReportInput) {
  return apiFetch<SiteReport>("/site-reports", { method: "POST", body: input });
}
