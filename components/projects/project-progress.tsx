"use client";

import { Check, TrendingUp } from "lucide-react";
import { useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  AttachButton,
  AttachmentList,
  PendingFiles,
  useAttachments,
} from "@/components/files/attachments";
import { useProjectId } from "@/components/projects/project-link";
import { HEALTH } from "@/components/projects/project-status";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Segmented, SegmentedItem } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Timeline, TimelineItem, TimelineMeta, TimelineTitle } from "@/components/ui/timeline";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { ProgressStage, ProgressUpdate, ProjectDetail, ScheduleHealth } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDateTime, formatPercent } from "@/lib/format";
import {
  useProgressStages,
  useProgressUpdates,
  useProject,
  useUpdateProgress,
} from "@/lib/queries/projects";

/*
 * Progress, measured one way for every project for now: the project lead
 * says which stage the site is at, and the stage says how far along it is
 * (the weight of the stages before it; see ProgressStage). Each update keeps
 * a note and any photos, so the history reads as the site's story.
 */

/** The share done once a site reaches `stageId`: what the server works out, previewed. */
function progressAt(stages: ProgressStage[], stageId: string): number {
  const index = stages.findIndex((stage) => stage.id === stageId);
  const done = stages.slice(0, Math.max(index, 0)).reduce((sum, stage) => sum + stage.weight, 0);
  return Math.round(done * 100) / 100;
}

const HEALTH_OPTIONS = Object.entries(HEALTH) as [
  ScheduleHealth,
  (typeof HEALTH)[ScheduleHealth],
][];

/** The project overview's lead card: where the site is, and how it got there. */
export function ProgressCard() {
  return (
    <Card>
      <QueryBoundary fallback={<ListSkeleton rows={4} />}>
        <ProgressContent />
      </QueryBoundary>
    </Card>
  );
}

function ProgressContent() {
  const { data: project } = useProject(useProjectId());
  const { data: stages } = useProgressStages();
  const { data: updates } = useProgressUpdates(project.id);
  const current = stages.findIndex((stage) => stage.name === project.stage);
  const now = new Date();

  return (
    <>
      <CardHeader>
        <CardTitle>Progress</CardTitle>
        <CardAction>
          {project.status !== "completed" && <UpdateProgress project={project} stages={stages} />}
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-lg font-semibold">
              {project.stage ?? (project.status === "completed" ? "Handed over" : "Not started")}
            </p>
            <p className="flex items-center gap-2 text-md">
              <span className="font-medium">{formatPercent(project.progress)} complete</span>
              {project.health && (
                <Badge tone={HEALTH[project.health].tone}>{HEALTH[project.health].label}</Badge>
              )}
            </p>
          </div>
          <StageTrack
            stages={stages}
            current={project.status === "completed" ? stages.length : current}
          />
        </div>

        {updates.length === 0 ? (
          <EmptyState
            icon={<TrendingUp />}
            title="No progress updates yet"
            description="Update progress when the site moves to a new stage, or when it's running late. The first update starts the project."
            className="py-6"
          />
        ) : (
          <Timeline aria-label="Progress updates, newest first">
            {updates.map((update) => (
              <UpdateEntry key={update.id} update={update} now={now} />
            ))}
          </Timeline>
        )}
      </CardContent>
    </>
  );
}

/**
 * The stages as a row of segments: done ones filled, the current one half,
 * the rest empty. Every stage is named in the list below it, so nothing is
 * left to colour alone.
 */
function StageTrack({ stages, current }: { stages: ProgressStage[]; current: number }) {
  return (
    <ol className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
      {stages.map((stage, index) => {
        const state = index < current ? "done" : index === current ? "current" : "upcoming";
        return (
          <li key={stage.id} className="flex min-w-0 flex-col gap-1.5">
            <span
              aria-hidden="true"
              className={cn(
                "h-1.5 rounded-full",
                state === "done" && "bg-data",
                state === "current" &&
                  "bg-[linear-gradient(90deg,var(--color-data)_50%,var(--color-line-strong)_50%)]",
                state === "upcoming" && "bg-line-strong",
              )}
            />
            <span
              className={cn(
                "flex items-center gap-1 truncate text-sm",
                state === "upcoming" ? "text-ink-3" : "text-ink",
                state === "current" && "font-medium",
              )}
            >
              {state === "done" && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
              <span className="truncate">{stage.name}</span>
              <span className="sr-only">
                {state === "done"
                  ? ", done"
                  : state === "current"
                    ? ", under way"
                    : ", not started"}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function UpdateEntry({ update, now }: { update: ProgressUpdate; now: Date }) {
  const health = HEALTH[update.health];
  return (
    <TimelineItem>
      <TimelineTitle className="flex flex-wrap items-center gap-2">
        <span>
          {update.stage.name} · {formatPercent(update.progress)}
        </span>
        <Badge tone={health.tone}>{health.label}</Badge>
      </TimelineTitle>
      <TimelineMeta>
        {update.author.name} · {formatDateTime(update.createdAt, now)}
      </TimelineMeta>
      {update.note && <p className="mt-1 text-md whitespace-pre-wrap">{update.note}</p>}
      <AttachmentList files={update.attachments} className="mt-1.5" />
    </TimelineItem>
  );
}

function UpdateProgress({ project, stages }: { project: ProjectDetail; stages: ProgressStage[] }) {
  const [open, setOpen] = useState(false);
  const update = useUpdateProgress(project.id);
  return (
    <Dialog open={open} onOpenChange={(next) => (update.isPending ? undefined : setOpen(next))}>
      <Button size="sm" onClick={() => setOpen(true)}>
        Update progress
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update progress</DialogTitle>
          <DialogDescription>{project.name}</DialogDescription>
        </DialogHeader>
        {/* Unmounts on close, so each update starts afresh. */}
        <UpdateForm
          project={project}
          stages={stages}
          update={update}
          onDone={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function UpdateForm({
  project,
  stages,
  update,
  onDone,
}: {
  project: ProjectDetail;
  stages: ProgressStage[];
  update: ReturnType<typeof useUpdateProgress>;
  onDone: () => void;
}) {
  const attachments = useAttachments();
  const [stageId, setStageId] = useState(
    stages.find((stage) => stage.name === project.stage)?.id ?? stages[0]?.id ?? "",
  );
  const [health, setHealth] = useState<ScheduleHealth>(project.health ?? "on_track");
  const [note, setNote] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  const last = stages.at(-1);

  const consequence =
    stageId === last?.id
      ? `${project.name} will be marked handed over.`
      : project.status === "planning"
        ? `This starts ${project.name}: it goes active.`
        : null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    if (attachments.uploading) return;
    update.mutate(
      {
        stageId,
        health,
        ...(note.trim() && { note: note.trim() }),
        ...(attachments.uploadIds.length > 0 && { uploadIds: attachments.uploadIds }),
      },
      {
        onSuccess: (saved) => {
          onDone();
          toast.success(`${project.name} is at ${saved.stage.name}`, {
            description: `${formatPercent(saved.progress)} complete`,
          });
        },
        onError: (error) =>
          setRefusal(
            error instanceof ApiError
              ? error.message
              : "The update wasn't saved. Check your connection and try again.",
          ),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="flex flex-col gap-4">
        <Field
          label="Stage the site is at"
          required
          hint={`${formatPercent(progressAt(stages, stageId))} complete at this stage`}
        >
          <Select value={stageId} onChange={(event) => setStageId(event.target.value)}>
            {stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="How it's going" required>
          <Segmented
            value={health}
            onValueChange={(value) => setHealth(value as ScheduleHealth)}
            aria-label="How it's going"
          >
            {HEALTH_OPTIONS.map(([value, view]) => (
              <SegmentedItem key={value} value={value}>
                {view.label}
              </SegmentedItem>
            ))}
          </Segmented>
        </Field>
        <Field label="Note" hint="What's done, what's next, what's holding it up">
          <Textarea
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-2">
          <PendingFiles attachments={attachments} />
          <div>
            <AttachButton
              attachments={attachments}
              disabled={update.isPending}
              label="Photos & files"
            />
          </div>
        </div>
        {consequence && <Alert tone="info">{consequence}</Alert>}
        {refusal && <Alert tone="danger">{refusal}</Alert>}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={update.isPending}>Cancel</Button>
        </DialogClose>
        <Button
          type="submit"
          variant="primary"
          disabled={update.isPending || attachments.uploading}
        >
          {update.isPending ? "Saving…" : attachments.uploading ? "Uploading…" : "Save update"}
        </Button>
      </DialogFooter>
    </form>
  );
}
