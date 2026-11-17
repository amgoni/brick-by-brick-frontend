"use client";

import { useQueryClient, useSuspenseQueries } from "@tanstack/react-query";
import {
  ArrowLeft,
  CircleCheck,
  Cloud,
  CloudLightning,
  CloudRain,
  ImagePlus,
  Minus,
  Plus,
  Sun,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { MAX_UPLOAD_BYTES, readAsBase64 } from "@/components/documents/document-status";
import { FieldHeader, useFieldSite } from "@/components/field/field-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, ChipGroup } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { Segmented, SegmentedItem } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { ProjectPhase, SiteReport } from "@/lib/api/types";
import {
  formatCount,
  formatDateParts,
  formatFileSize,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { documentQueries, useUpload } from "@/lib/queries/documents";
import { fieldQueries } from "@/lib/queries/field";
import { projectQueries, useFileSiteReport } from "@/lib/queries/projects";

const WEATHER = [
  { value: "Sunny", icon: Sun },
  { value: "Cloudy", icon: Cloud },
  { value: "Rain", icon: CloudRain },
  { value: "Storm", icon: CloudLightning },
] as const;

/** The day's report from site: it goes in the project's reports, and moves its phases on. */
export function FieldReport() {
  return (
    <QueryBoundary
      fallback={
        <>
          <FieldHeader>
            <Skeleton className="h-6 w-40" />
          </FieldHeader>
          <div className="flex flex-col gap-3 p-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-24 rounded-xl" />
            ))}
          </div>
        </>
      }
    >
      <ReportForm />
    </QueryBoundary>
  );
}

function Stepper({
  label,
  value,
  onChange,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  max: number;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-3.5 py-2.5 last:border-b-0">
      <span className="text-md">{label}</span>
      <span className="flex items-center gap-2">
        <Button
          size="icon"
          aria-label={`Fewer: ${label.toLowerCase()}`}
          disabled={value <= 0}
          onClick={() => onChange(Math.max(0, value - 1))}
        >
          <Minus />
        </Button>
        <span aria-live="polite" className="w-10 text-center text-lg font-semibold tabular-nums">
          {value}
        </span>
        <Button
          size="icon"
          aria-label={`More: ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          <Plus />
        </Button>
      </span>
    </div>
  );
}

/** A day's title from its notes: the first sentence, kept short. */
const titleFrom = (notes: string) => {
  const first = notes.trim().split(/(?<=[.!?])\s|\n/)[0] ?? "";
  return first.length > 80 ? `${first.slice(0, 77)}…` : first;
};

function ReportForm() {
  const queryClient = useQueryClient();
  const [siteId] = useFieldSite();
  const [{ data: today }] = useSuspenseQueries({ queries: [fieldQueries.today(siteId)] });
  const projectId = today.site.id;
  const [{ data: project }, { data: phases }] = useSuspenseQueries({
    queries: [projectQueries.detail(projectId), projectQueries.phases(projectId)],
  });
  const file = useFileSiteReport();
  const upload = useUpload();

  const underWay = phases.filter((phase) => phase.progress > 0 && phase.progress < 1);
  const [weather, setWeather] = useState<string>("Cloudy");
  const [direct, setDirect] = useState(project.crewSplit?.direct ?? project.crew?.onSite ?? 0);
  const [subcontract, setSubcontract] = useState(project.crewSplit?.subcontract ?? 0);
  const [hoursLost, setHoursLost] = useState(0);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [incident, setIncident] = useState<"no" | "yes">("no");
  const [incidentText, setIncidentText] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [filed, setFiled] = useState<SiteReport | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const parts = formatDateParts(new Date());

  const share = (phase: ProjectPhase) => progress[phase.id] ?? phase.progress;
  const nudge = (phase: ProjectPhase, by: number) =>
    setProgress((current) => ({
      ...current,
      [phase.id]: Math.min(1, Math.max(0, Math.round((share(phase) + by) * 100) / 100)),
    }));

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    const chosen = [...files];
    const tooBig = chosen.filter((entry) => entry.size > MAX_UPLOAD_BYTES);
    if (tooBig.length) toast.error(`${formatCount(tooBig.length, "photo")} over 10 MB left out`);
    setPhotos((current) =>
      [...current, ...chosen.filter((entry) => entry.size <= MAX_UPLOAD_BYTES)].slice(0, 10),
    );
    if (photoInput.current) photoInput.current.value = "";
  };

  const submit = async () => {
    setRefusal(null);
    const found = {
      notes: notes.trim() ? undefined : "Say what got done, and what's blocked.",
      incident:
        incident === "yes" && !incidentText.trim()
          ? "Say what happened, who was involved, and the first aid given."
          : undefined,
    };
    if (found.notes || found.incident) {
      setErrors(found);
      return;
    }
    try {
      // Photos first, into the site's documents; then the report, with how many went.
      if (photos.length) {
        const folders = await queryClient.fetchQuery(documentQueries.folders());
        const folder =
          folders.find(
            (entry) => entry.project?.id === projectId && entry.name === "Site reports",
          ) ?? folders.find((entry) => entry.project?.id === projectId && entry.parentId === null);
        if (!folder) throw new Error("This site has no documents folder for the photos.");
        for (const [index, photo] of photos.entries()) {
          setStage(`Sending photo ${index + 1} of ${photos.length}…`);
          await upload.mutateAsync({
            folderId: folder.id,
            name: `Site photo, ${today.site.name}, ${parts.day} ${parts.month}`,
            fileName: photo.name,
            content: await readAsBase64(photo),
          });
        }
      }
      setStage("Sending the report…");
      const moved = underWay
        .filter(
          (phase) => progress[phase.id] !== undefined && progress[phase.id] !== phase.progress,
        )
        .map((phase) => ({ phaseId: phase.id, progress: progress[phase.id]! }));
      const report = await file.mutateAsync({
        projectId,
        title: titleFrom(notes),
        crewOnSite: direct + subcontract,
        weather,
        hoursLost,
        summary: notes.trim(),
        ...(moved.length && { progress: moved }),
        ...(incident === "yes" && { incident: incidentText.trim() }),
        photoCount: photos.length,
      });
      void queryClient.invalidateQueries({ queryKey: fieldQueries.all() });
      setFiled(report);
    } catch (error) {
      setRefusal(
        error instanceof ApiError || error instanceof Error
          ? error.message
          : "The report wasn't sent. Try again.",
      );
    } finally {
      setStage(null);
    }
  };

  const header = (
    <FieldHeader>
      <Button size="icon" variant="ghost" aria-label="Back to Today" asChild>
        <Link href="/field">
          <ArrowLeft />
        </Link>
      </Button>
      <div className="min-w-0 text-center leading-tight">
        <div className="text-md font-semibold">Daily site report</div>
        <div className="truncate text-xs text-ink-3">
          {today.site.name} · {parts.weekday} {parts.day} {parts.month}
        </div>
      </div>
      <span className="size-control" aria-hidden="true" />
    </FieldHeader>
  );

  if (filed) {
    return (
      <>
        {header}
        <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <CircleCheck aria-hidden="true" className="size-14 text-success" />
          <h1 className="text-2xl font-semibold">Report filed</h1>
          <p className="max-w-[32ch] text-md text-ink-2">
            In the site reports for {today.site.name}
            {filed.photoCount > 0 &&
              `, with ${formatCount(filed.photoCount, "photo")} in its documents`}
            .{incident === "yes" && " The incident is on the project's open issues."}
          </p>
          <Button variant="primary" asChild>
            <Link href="/field">Back to Today</Link>
          </Button>
          <Button asChild>
            <Link href={`/projects/${projectId}/reports`}>See it with the others</Link>
          </Button>
        </main>
      </>
    );
  }

  const busy = stage !== null;
  return (
    <>
      {header}
      <main className="flex flex-col gap-5 p-4 pb-6">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-md font-semibold">Weather</legend>
          <ChipGroup
            value={weather}
            onValueChange={setWeather}
            aria-label="Weather"
            className="flex-wrap"
          >
            {WEATHER.map(({ value, icon: Icon }) => (
              <Chip key={value} value={value}>
                <Icon aria-hidden="true" className="size-4" />
                {value}
              </Chip>
            ))}
          </ChipGroup>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-md font-semibold">Workforce on site</legend>
          <Card>
            <Stepper label="Direct labour" value={direct} onChange={setDirect} max={2000} />
            <Stepper
              label="Subcontractors"
              value={subcontract}
              onChange={setSubcontract}
              max={2000}
            />
            <Stepper
              label="Hours lost to delays"
              value={hoursLost}
              onChange={setHoursLost}
              max={24}
            />
          </Card>
          <p className="text-sm text-ink-3">
            Pre-filled from the gate log: {formatNumber(today.stats.onSite)} clocked in today.
          </p>
        </fieldset>

        {underWay.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-md font-semibold">Progress</legend>
            <Card>
              {underWay.map((phase) => (
                <div
                  key={phase.id}
                  className="flex flex-col gap-2 border-b border-line px-3.5 py-3 last:border-b-0"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{phase.name}</span>
                    <span className="text-sm text-ink-2 tabular-nums">
                      {formatPercent(share(phase))}
                      {share(phase) !== phase.progress && (
                        <span className="text-ink-3"> (was {formatPercent(phase.progress)})</span>
                      )}
                    </span>
                  </div>
                  <Progress value={share(phase) * 100} aria-label={`${phase.name}, complete`} />
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      aria-label={`${phase.name}: 5% less`}
                      onClick={() => nudge(phase, -0.05)}
                      disabled={share(phase) <= 0}
                    >
                      −5%
                    </Button>
                    <Button
                      aria-label={`${phase.name}: 5% more`}
                      onClick={() => nudge(phase, 0.05)}
                      disabled={share(phase) >= 1}
                    >
                      +5%
                    </Button>
                  </div>
                </div>
              ))}
            </Card>
          </fieldset>
        )}

        <Field label="Work done and notes" required error={errors.notes}>
          <Textarea
            rows={4}
            value={notes}
            maxLength={1000}
            placeholder="What got done, what's blocked, anything the office should know"
            onChange={(event) => {
              setNotes(event.target.value);
              setErrors((current) => ({ ...current, notes: undefined }));
            }}
          />
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-md font-semibold">Photos</legend>
          <div className="grid grid-cols-3 gap-2">
            {photos.map((photo, index) => (
              <div
                key={`${photo.name}-${index}`}
                className="relative flex aspect-square flex-col justify-end overflow-hidden rounded-lg border border-line bg-surface-muted p-1.5"
              >
                <span className="truncate text-2xs text-ink-2">{photo.name}</span>
                <span className="text-2xs text-ink-3">{formatFileSize(photo.size)}</span>
                <button
                  type="button"
                  aria-label={`Remove ${photo.name}`}
                  onClick={() => setPhotos((current) => current.filter((_, at) => at !== index))}
                  className="absolute top-1 right-1 grid size-7 place-items-center rounded-full border border-line bg-surface"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {photos.length < 10 && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-[1.5px] border-dashed border-line-strong text-sm text-ink-3">
                <ImagePlus aria-hidden="true" className="size-5" />
                Add photo
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  className="sr-only"
                  onChange={(event) => addPhotos(event.target.files)}
                />
              </label>
            )}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend id="incident-label" className="mb-2 text-md font-semibold">
            Any safety incidents today?
          </legend>
          <Segmented
            value={incident}
            onValueChange={(value) => setIncident(value as "no" | "yes")}
            aria-labelledby="incident-label"
          >
            <SegmentedItem value="no" className="min-w-20">
              No
            </SegmentedItem>
            <SegmentedItem value="yes" className="min-w-20">
              Yes
            </SegmentedItem>
          </Segmented>
          {incident === "yes" && (
            <Field label="What happened" required error={errors.incident}>
              <Textarea
                rows={3}
                value={incidentText}
                maxLength={500}
                placeholder="What happened, who was involved, first aid given"
                onChange={(event) => {
                  setIncidentText(event.target.value);
                  setErrors((current) => ({ ...current, incident: undefined }));
                }}
              />
            </Field>
          )}
        </fieldset>

        {refusal && (
          <Alert tone="danger" role="alert" title="The report wasn't sent">
            {refusal}
          </Alert>
        )}
        <div className="flex flex-col gap-1.5">
          <Button variant="primary" className="w-full" loading={busy} onClick={() => void submit()}>
            Submit report
          </Button>
          <p aria-live="polite" className="text-center text-sm text-ink-3">
            {stage ?? "Keep this open until it's sent: it doesn't work offline yet."}
          </p>
        </div>
      </main>
    </>
  );
}
