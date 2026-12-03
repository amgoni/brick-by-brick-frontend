import type { ProgressStage } from "@/lib/api/types";
import type { Db, ProgressRecord, ProjectRecord } from "./seed";

/*
 * How far a project has got, from the stage its project lead last put it at.
 * The seed and the routes both use these, so the figure is worked out one way.
 */

/** A project's most recent progress update, if it has had one. */
export function latestFor(
  updates: ProgressRecord[],
  projectId: string,
): ProgressRecord | undefined {
  let latest: ProgressRecord | undefined;
  for (const update of updates) {
    if (update.projectId === projectId && (!latest || update.createdAt > latest.createdAt)) {
      latest = update;
    }
  }
  return latest;
}

/**
 * The share of the works done at a stage: the weight of every stage before
 * it. No update yet means nothing done. Rounded to the whole per cent, which
 * is as precise as a stage can claim to be.
 */
export function progressOf(stages: ProgressStage[], update: ProgressRecord | undefined): number {
  if (!update) return 0;
  const index = stages.findIndex((stage) => stage.id === update.stageId);
  const before = stages.slice(0, Math.max(index, 0));
  const done = before.reduce((total, stage) => total + stage.weight, 0);
  return Math.round(done * 100) / 100;
}

/**
 * Where a project is, from its latest progress update: the stage, the
 * progress that stage makes, and how it's doing while it's active.
 */
export function standing(db: Db, project: ProjectRecord) {
  const latest = latestFor(db.progressUpdates, project.id);
  const stage = db.progressStages.find((entry) => entry.id === latest?.stageId);
  return {
    stage: stage?.name ?? null,
    progress: project.status === "completed" ? 1 : progressOf(db.progressStages, latest),
    health: project.status === "active" ? (latest?.health ?? "on_track") : null,
  };
}

/** When someone last reported from a project's site; null if nobody has. */
export function lastReportAt(db: Db, projectId: string): string | null {
  let last: string | null = null;
  for (const report of db.siteReports) {
    if (report.project.id === projectId && (!last || report.submittedAt > last)) {
      last = report.submittedAt;
    }
  }
  return last;
}
