"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { useProjectId } from "@/components/projects/project-link";
import {
  hasErrors,
  LIMITS,
  toIssueInput,
  toReportInput,
  toSiteDetailsInput,
  toSubcontractorInput,
  validateIssue,
  validateReport,
  validateSiteDetails,
  validateSubcontractor,
  WEATHER,
  type IssueDraft,
  type ReportDraft,
  type SiteDetailsDraft,
  type SubcontractorDraft,
} from "@/components/projects/project-rules";
import { ISSUE_SEVERITY } from "@/components/projects/project-status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input, MoneyInput, NumberInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { IssueSeverity } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { peopleQueries } from "@/lib/queries/people";
import {
  projectQueries,
  useAddSubcontractor,
  useFileSiteReport,
  useLogIssue,
  useUpdateSiteDetails,
} from "@/lib/queries/projects";
import { supplierQueries } from "@/lib/queries/suppliers";

/*
 * The forms on a project's page. Each opener owns its dialog and mutation and
 * stays mounted, so the answer always lands; the form inside unmounts when the
 * dialog closes, so every opening starts afresh. The forms read the project's
 * id from its page, so they live inside a QueryBoundary.
 */

/** Open/closed, reset when the page is hidden (it stays mounted after you leave). */
function useOpen() {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => () => setOpen(false), []);
  return [open, setOpen] as const;
}

/** The server's words when it refused, or a plain fallback. */
const refusedWith = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

function FormSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-4 p-5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-control" />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Site details
// ---------------------------------------------------------------------------

export function EditSiteDetails() {
  const [open, setOpen] = useOpen();
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Edit
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit site details</DialogTitle>
            <DialogDescription>
              What&rsquo;s being built, where, and who runs the site.
            </DialogDescription>
          </DialogHeader>
          <QueryBoundary fallback={<FormSkeleton rows={5} />}>
            <SiteDetailsForm onDone={() => setOpen(false)} />
          </QueryBoundary>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SiteDetailsForm({ onDone }: { onDone: () => void }) {
  const id = useProjectId();
  const [{ data: project }, { data: people }] = useSuspenseQueries({
    queries: [projectQueries.detail(id), peopleQueries.list()],
  });
  const update = useUpdateSiteDetails(id);
  const [draft, setDraft] = useState<SiteDetailsDraft>({
    address: project.address,
    scope: project.scope,
    contractType: project.contractType,
    permitNumber: project.permitNumber ?? "",
    siteEngineerId: project.siteEngineer?.id ?? "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof SiteDetailsDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const set = <K extends keyof SiteDetailsDraft>(key: K, value: SiteDetailsDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateSiteDetails(draft);
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    update.mutate(toSiteDetailsInput(draft), {
      onSuccess: (saved) => {
        onDone();
        toast.success(`${saved.name}: site details saved`);
      },
      onError: (error) => setRefusal(refusedWith(error, "Nothing was saved. Try again.")),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="Site address" required error={errors.address}>
          <Input
            value={draft.address}
            maxLength={LIMITS.address}
            onChange={(event) => set("address", event.target.value)}
          />
        </Field>
        <Field label="What's being built" required error={errors.scope}>
          <Input
            value={draft.scope}
            maxLength={LIMITS.scope}
            onChange={(event) => set("scope", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contract" required error={errors.contractType}>
            <Input
              value={draft.contractType}
              maxLength={LIMITS.contractType}
              onChange={(event) => set("contractType", event.target.value)}
            />
          </Field>
          <Field label="Building permit" hint="Leave blank if none yet">
            <Input
              value={draft.permitNumber}
              maxLength={LIMITS.permitNumber}
              className="font-mono"
              onChange={(event) => set("permitNumber", event.target.value)}
            />
          </Field>
        </div>
        <Field label="Site engineer">
          <Select
            value={draft.siteEngineerId}
            onChange={(event) => set("siteEngineerId", event.target.value)}
          >
            <option value="">Not assigned</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · {person.role}
              </option>
            ))}
          </Select>
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="Nothing was saved">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={update.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={update.isPending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Issues
// ---------------------------------------------------------------------------

export function LogIssue() {
  const [open, setOpen] = useOpen();
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus />
        Log issue
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log an issue</DialogTitle>
            <DialogDescription>
              Something wrong on site that someone has to deal with.
            </DialogDescription>
          </DialogHeader>
          <QueryBoundary fallback={<FormSkeleton rows={4} />}>
            <IssueForm onDone={() => setOpen(false)} />
          </QueryBoundary>
        </DialogContent>
      </Dialog>
    </>
  );
}

function IssueForm({ onDone }: { onDone: () => void }) {
  const id = useProjectId();
  const [{ data: team }, { data: people }] = useSuspenseQueries({
    queries: [projectQueries.team(id), peopleQueries.list()],
  });
  const log = useLogIssue(id);
  const [draft, setDraft] = useState<IssueDraft>({
    severity: "",
    title: "",
    description: "",
    assigneeId: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof IssueDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  // The site team first: they're who issues usually go to.
  const onTeam = new Set(team.members.map((member) => member.person.id));
  const sorted = [...people].sort((a, b) => Number(onTeam.has(b.id)) - Number(onTeam.has(a.id)));

  const set = <K extends keyof IssueDraft>(key: K, value: IssueDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateIssue(draft);
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    log.mutate(toIssueInput(draft), {
      onSuccess: (issue) => {
        onDone();
        toast.success("Issue logged", {
          description: issue.assignee
            ? `${issue.title} · assigned to ${issue.assignee.name}`
            : issue.title,
        });
      },
      onError: (error) => setRefusal(refusedWith(error, "The issue wasn't logged. Try again.")),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="What's wrong" required error={errors.title}>
          <Input
            value={draft.title}
            maxLength={LIMITS.issueTitle}
            placeholder="Scaffold tie missing, level 5 east"
            onChange={(event) => set("title", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="How serious" required error={errors.severity}>
            <Select
              value={draft.severity}
              onChange={(event) => set("severity", event.target.value as IssueSeverity)}
            >
              <option value="" disabled>
                Choose
              </option>
              {Object.entries(ISSUE_SEVERITY).map(([value, view]) => (
                <option key={value} value={value}>
                  {view.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Assign to">
            <Select
              value={draft.assigneeId}
              onChange={(event) => set("assigneeId", event.target.value)}
            >
              <option value="">Nobody yet</option>
              {sorted.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                  {onTeam.has(person.id) ? "" : ` · ${person.role}`}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="Detail"
          hint={`${draft.description.length} of ${LIMITS.issueDescription} characters`}
        >
          <Textarea
            value={draft.description}
            maxLength={LIMITS.issueDescription}
            onChange={(event) => set("description", event.target.value)}
          />
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="The issue wasn't logged">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={log.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={log.isPending}>
          Log issue
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Subcontractors
// ---------------------------------------------------------------------------

export function AddSubcontractor() {
  const [open, setOpen] = useOpen();
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Add
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a subcontractor</DialogTitle>
            <DialogDescription>
              Engaged for a trade on this project, at a contract value.
            </DialogDescription>
          </DialogHeader>
          <QueryBoundary fallback={<FormSkeleton rows={3} />}>
            <SubcontractorForm onDone={() => setOpen(false)} />
          </QueryBoundary>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SubcontractorForm({ onDone }: { onDone: () => void }) {
  const id = useProjectId();
  const [{ data: suppliers }, { data: team }] = useSuspenseQueries({
    queries: [supplierQueries.list(), projectQueries.team(id)],
  });
  const add = useAddSubcontractor(id);
  const [draft, setDraft] = useState<SubcontractorDraft>({
    supplierId: "",
    trade: "",
    contractValue: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof SubcontractorDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const engaged = new Set(team.subcontractors.map((subcontractor) => subcontractor.name));
  const choices = suppliers.filter((supplier) => supplier.category === "Subcontractor");

  const set = <K extends keyof SubcontractorDraft>(key: K, value: SubcontractorDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateSubcontractor(draft);
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    add.mutate(toSubcontractorInput(draft), {
      onSuccess: (subcontractor) => {
        onDone();
        toast.success(`${subcontractor.name} added`, {
          description: `${subcontractor.trade} · ${formatMoney(subcontractor.contractValue)}`,
        });
      },
      onError: (error) => setRefusal(refusedWith(error, "They weren't added. Try again.")),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field
          label="Subcontractor"
          required
          error={errors.supplierId}
          hint={
            <>
              From the suppliers filed under Subcontractor.{" "}
              <Link href="/suppliers" className="text-accent hover:underline">
                Add one there
              </Link>{" "}
              if they&rsquo;re new.
            </>
          }
        >
          <Select
            value={draft.supplierId}
            onChange={(event) => set("supplierId", event.target.value)}
          >
            <option value="" disabled>
              Choose a subcontractor
            </option>
            {choices.map((supplier) => (
              <option
                key={supplier.id}
                value={supplier.id}
                disabled={supplier.status === "blocked" || engaged.has(supplier.name)}
              >
                {supplier.name}
                {engaged.has(supplier.name) && " (already on this project)"}
                {supplier.status === "blocked" && " (blocked)"}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Trade on this job" required error={errors.trade}>
            <Input
              value={draft.trade}
              maxLength={LIMITS.trade}
              placeholder="Plumbing & electrical"
              onChange={(event) => set("trade", event.target.value)}
            />
          </Field>
          <Field label="Contract value" required error={errors.contractValue}>
            <MoneyInput
              value={draft.contractValue}
              onValueChange={(value) => set("contractValue", value)}
            />
          </Field>
        </div>
        {refusal && (
          <Alert tone="danger" role="alert" title="They weren't added">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={add.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={add.isPending}>
          Add subcontractor
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Daily report
// ---------------------------------------------------------------------------

/**
 * The day's report from the office: the same report the field app files from
 * site. Photos come with file storage.
 */
export function DailyReportSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const file = useFileSiteReport();
  return (
    <Sheet open={open} onOpenChange={(next) => (file.isPending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Daily report</SheetTitle>
          <SheetDescription>
            The day on site: who was there, the weather, what got done.
          </SheetDescription>
        </SheetHeader>
        <QueryBoundary fallback={<FormSkeleton rows={5} />}>
          <ReportForm file={file} onDone={() => onOpenChange(false)} />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function ReportForm({
  file,
  onDone,
}: {
  file: ReturnType<typeof useFileSiteReport>;
  onDone: () => void;
}) {
  const id = useProjectId();
  const [{ data: project }] = useSuspenseQueries({ queries: [projectQueries.detail(id)] });
  const [draft, setDraft] = useState<ReportDraft>({
    title: "",
    crewOnSite: project.crew ? String(project.crew.onSite) : "",
    weather: "",
    hoursLost: "0",
    summary: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ReportDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const set = <K extends keyof ReportDraft>(key: K, value: ReportDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateReport(draft);
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    file.mutate(toReportInput(project.id, draft), {
      onSuccess: (report) => {
        onDone();
        toast.success(`Daily report filed for ${report.project.name}`, {
          description: report.title,
        });
      },
      onError: (error) => setRefusal(refusedWith(error, "The report wasn't filed. Try again.")),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="What the day was about" required error={errors.title}>
          <Input
            value={draft.title}
            maxLength={LIMITS.reportTitle}
            placeholder="Level 6 slab formwork"
            onChange={(event) => set("title", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Crew on site"
            required
            error={errors.crewOnSite}
            hint={project.crew ? `${project.crew.rostered} rostered` : undefined}
          >
            <NumberInput
              value={draft.crewOnSite}
              onValueChange={(value) => set("crewOnSite", value)}
            />
          </Field>
          <Field label="Weather" required error={errors.weather}>
            <Select value={draft.weather} onChange={(event) => set("weather", event.target.value)}>
              <option value="" disabled>
                Choose
              </option>
              {WEATHER.map((weather) => (
                <option key={weather} value={weather}>
                  {weather}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Hours lost" required error={errors.hoursLost}>
            <NumberInput
              value={draft.hoursLost}
              onValueChange={(value) => set("hoursLost", value)}
              suffix="h"
            />
          </Field>
        </div>
        <Field
          label="Summary"
          required
          error={errors.summary}
          hint={`${draft.summary.length} of ${LIMITS.summary} characters`}
        >
          <Textarea
            rows={6}
            value={draft.summary}
            maxLength={LIMITS.summary}
            placeholder="What got done, what held it up, what tomorrow needs"
            onChange={(event) => set("summary", event.target.value)}
          />
        </Field>
        <Alert tone="info">Photos are added from the field app once file storage arrives.</Alert>
        {refusal && (
          <Alert tone="danger" role="alert" title="The report wasn't filed">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={file.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={file.isPending}>
          File report
        </Button>
      </SheetFooter>
    </form>
  );
}
