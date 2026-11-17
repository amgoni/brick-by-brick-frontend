import type {
  IssueInput,
  IssueSeverity,
  Project,
  ProjectInput,
  ProjectType,
  SiteDetailsInput,
  SiteReportInput,
  SubcontractorInput,
} from "@/lib/api/types";
import { parseNumber } from "@/lib/utils";

/*
 * The project forms' rules, as plain functions: what each draft holds (text,
 * as typed or picked), what's wrong with it, and the request body it becomes.
 * The server checks all of it again.
 */

export const LIMITS = {
  name: 80,
  area: 60,
  city: 40,
  address: 160,
  scope: 160,
  contractType: 80,
  permitNumber: 40,
  issueTitle: 120,
  issueDescription: 500,
  trade: 60,
  reportTitle: 80,
  summary: 1000,
} as const;

type Errors<T> = Partial<Record<keyof T, string>>;

/** Whether there's anything to fix. */
export const hasErrors = (errors: object) => Object.values(errors).some(Boolean);

const optional = (value: string) => value.trim() || undefined;

// ---------------------------------------------------------------------------
// A new project
// ---------------------------------------------------------------------------

export interface ProjectDraft {
  name: string;
  code: string;
  type: ProjectType | "";
  /** "" for the company's own development. */
  clientId: string;
  area: string;
  city: string;
  address: string;
  scope: string;
  contractType: string;
  budget: string;
  startDate: string;
  targetDate: string;
  managerId: string;
}

export type ProjectErrors = Errors<ProjectDraft>;

export const EMPTY_PROJECT: ProjectDraft = {
  name: "",
  code: "",
  type: "",
  clientId: "",
  area: "",
  city: "Lagos",
  address: "",
  scope: "",
  contractType: "",
  budget: "",
  startDate: "",
  targetDate: "",
  managerId: "",
};

/**
 * A code to start from: the initials of the first three words ("Ajah Gardens
 * Phase II" → AGP), or with fewer words, the name's first three letters
 * ("Lekki Palms" → LEK). Someone can always type another.
 */
export function suggestCode(name: string): string {
  const words = name
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter(Boolean);
  const code =
    words.length >= 3
      ? words
          .map((word) => word[0])
          .join("")
          .slice(0, 3)
      : words.join("").slice(0, 3);
  return code.length === 3 ? code : "";
}

export function validateProject(
  draft: ProjectDraft,
  { projects }: { projects: Pick<Project, "code" | "name">[] },
): ProjectErrors {
  const errors: ProjectErrors = {};
  if (!draft.name.trim()) errors.name = "Enter the project's name.";
  const code = draft.code.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) errors.code = "Three letters, like LPR.";
  else {
    const taken = projects.find((project) => project.code === code);
    if (taken) errors.code = `${code} is ${taken.name}'s code.`;
  }
  if (!draft.type) errors.type = "Choose what kind of project it is.";
  if (!draft.area.trim()) errors.area = "Enter the neighbourhood.";
  if (!draft.city.trim()) errors.city = "Enter the city.";
  if (!draft.address.trim()) errors.address = "Enter the site address.";
  if (!draft.scope.trim()) errors.scope = "Say what's being built.";
  if (!draft.contractType.trim()) errors.contractType = "Enter the contract type.";
  const budget = parseNumber(draft.budget);
  if (budget === null || budget <= 0) errors.budget = "Enter the budget.";
  if (!draft.startDate) errors.startDate = "Choose when work starts.";
  if (!draft.targetDate) errors.targetDate = "Choose the planned completion.";
  else if (draft.startDate && draft.targetDate <= draft.startDate) {
    errors.targetDate = "Completion comes after the start.";
  }
  if (!draft.managerId) errors.managerId = "Choose who manages it.";
  return errors;
}

export function toProjectInput(draft: ProjectDraft): ProjectInput {
  return {
    name: draft.name.trim(),
    code: draft.code.trim().toUpperCase(),
    type: draft.type as ProjectType,
    ...(draft.clientId && { clientId: draft.clientId }),
    area: draft.area.trim(),
    city: draft.city.trim(),
    address: draft.address.trim(),
    scope: draft.scope.trim(),
    contractType: draft.contractType.trim(),
    budget: parseNumber(draft.budget) ?? 0,
    startDate: draft.startDate,
    targetDate: draft.targetDate,
    managerId: draft.managerId,
  };
}

// ---------------------------------------------------------------------------
// Site details
// ---------------------------------------------------------------------------

export interface SiteDetailsDraft {
  address: string;
  scope: string;
  contractType: string;
  permitNumber: string;
  /** "" for nobody. */
  siteEngineerId: string;
}

export type SiteDetailsErrors = Errors<SiteDetailsDraft>;

export function validateSiteDetails(draft: SiteDetailsDraft): SiteDetailsErrors {
  const errors: SiteDetailsErrors = {};
  if (!draft.address.trim()) errors.address = "Enter the site address.";
  if (!draft.scope.trim()) errors.scope = "Say what's being built.";
  if (!draft.contractType.trim()) errors.contractType = "Enter the contract type.";
  return errors;
}

/** Fields left blank are left out, which clears them: it's a PUT. */
export function toSiteDetailsInput(draft: SiteDetailsDraft): SiteDetailsInput {
  const permitNumber = optional(draft.permitNumber);
  return {
    address: draft.address.trim(),
    scope: draft.scope.trim(),
    contractType: draft.contractType.trim(),
    ...(permitNumber && { permitNumber }),
    ...(draft.siteEngineerId && { siteEngineerId: draft.siteEngineerId }),
  };
}

// ---------------------------------------------------------------------------
// An issue
// ---------------------------------------------------------------------------

export interface IssueDraft {
  severity: IssueSeverity | "";
  title: string;
  description: string;
  assigneeId: string;
}

export type IssueErrors = Errors<IssueDraft>;

export function validateIssue(draft: IssueDraft): IssueErrors {
  const errors: IssueErrors = {};
  if (!draft.severity) errors.severity = "Choose how serious it is.";
  if (!draft.title.trim()) errors.title = "Say what's wrong.";
  return errors;
}

export function toIssueInput(draft: IssueDraft): IssueInput {
  const description = optional(draft.description);
  return {
    severity: draft.severity as IssueSeverity,
    title: draft.title.trim(),
    ...(description && { description }),
    ...(draft.assigneeId && { assigneeId: draft.assigneeId }),
  };
}

// ---------------------------------------------------------------------------
// A subcontractor
// ---------------------------------------------------------------------------

export interface SubcontractorDraft {
  supplierId: string;
  trade: string;
  contractValue: string;
}

export type SubcontractorErrors = Errors<SubcontractorDraft>;

export function validateSubcontractor(draft: SubcontractorDraft): SubcontractorErrors {
  const errors: SubcontractorErrors = {};
  if (!draft.supplierId) errors.supplierId = "Choose a subcontractor.";
  if (!draft.trade.trim()) errors.trade = "Enter their trade on this job.";
  const value = parseNumber(draft.contractValue);
  if (value === null || value <= 0) errors.contractValue = "Enter the contract value.";
  return errors;
}

export function toSubcontractorInput(draft: SubcontractorDraft): SubcontractorInput {
  return {
    supplierId: draft.supplierId,
    trade: draft.trade.trim(),
    contractValue: parseNumber(draft.contractValue) ?? 0,
  };
}

// ---------------------------------------------------------------------------
// A daily site report
// ---------------------------------------------------------------------------

/** How the site describes the weather: the field app offers the same. */
export const WEATHER = ["Clear", "Cloudy", "Light rain", "Heavy rain", "Harmattan haze"] as const;

export interface ReportDraft {
  title: string;
  crewOnSite: string;
  weather: string;
  hoursLost: string;
  summary: string;
}

export type ReportErrors = Errors<ReportDraft>;

export function validateReport(draft: ReportDraft): ReportErrors {
  const errors: ReportErrors = {};
  if (!draft.title.trim()) errors.title = "Say what the day was about.";
  const crew = parseNumber(draft.crewOnSite);
  if (crew === null) errors.crewOnSite = "Enter how many were on site.";
  if (!draft.weather) errors.weather = "Choose the weather.";
  const lost = parseNumber(draft.hoursLost);
  if (lost === null) errors.hoursLost = "Enter the hours lost, 0 if none.";
  else if (lost > 24) errors.hoursLost = "A day has 24 hours.";
  if (!draft.summary.trim()) errors.summary = "Write what happened.";
  return errors;
}

export function toReportInput(projectId: string, draft: ReportDraft): SiteReportInput {
  return {
    projectId,
    title: draft.title.trim(),
    crewOnSite: parseNumber(draft.crewOnSite) ?? 0,
    weather: draft.weather,
    hoursLost: parseNumber(draft.hoursLost) ?? 0,
    summary: draft.summary.trim(),
  };
}
