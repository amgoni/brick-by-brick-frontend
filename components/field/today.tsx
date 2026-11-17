"use client";

import { useQueryClient, useSuspenseQueries } from "@tanstack/react-query";
import {
  Camera,
  ChevronRight,
  ClipboardPen,
  MapPin,
  PackagePlus,
  Plus,
  Stamp,
  TriangleAlert,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { readAsBase64 } from "@/components/documents/document-status";
import { FieldHeader, useFieldSite } from "@/components/field/field-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Input, NumberInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { FieldToday, IssueSeverity } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import {
  formatCount,
  formatDate,
  formatDateParts,
  formatGreeting,
  formatNumber,
  formatTime,
  toISODate,
} from "@/lib/format";
import { documentQueries, useUpload } from "@/lib/queries/documents";
import {
  fieldQueries,
  useAddTask,
  useRequestMaterials,
  useToggleClock,
  useToggleTask,
} from "@/lib/queries/field";
import { inventoryQueries } from "@/lib/queries/inventory";
import { meQueries } from "@/lib/queries/me";
import { useLogIssue } from "@/lib/queries/projects";
import { parseNumber } from "@/lib/utils";

const refusedWith = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

export function Today() {
  return (
    <QueryBoundary fallback={<TodaySkeleton />}>
      <TodayBody />
    </QueryBoundary>
  );
}

function TodaySkeleton() {
  return (
    <>
      <FieldHeader>
        <Skeleton className="h-6 w-48" />
      </FieldHeader>
      <div className="flex flex-col gap-3 p-4">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </>
  );
}

function TodayBody() {
  const [siteId, setSite] = useFieldSite();
  const [{ data: today }, { data: me }] = useSuspenseQueries({
    queries: [fieldQueries.today(siteId), meQueries.user()],
  });
  const now = new Date();
  const parts = formatDateParts(now);
  const firstName = me.name.split(" ")[0];

  return (
    <>
      <FieldHeader>
        <label className="flex min-w-0 items-center gap-1.5">
          <MapPin aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
          <select
            aria-label="Site"
            value={today.site.id}
            onChange={(event) => setSite(event.target.value)}
            className="min-w-0 truncate rounded-md bg-transparent py-2 pr-1 text-md font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            {today.sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>
        </label>
      </FieldHeader>

      <main className="flex flex-col gap-4 p-4 pb-6">
        <div>
          <p className="text-sm text-ink-3">
            {parts.weekday}, {formatDate(now, "short")}
          </p>
          <h1 className="text-2xl font-semibold">
            {formatGreeting(now)}, {firstName}
          </h1>
        </div>

        <ClockCard today={today} />

        <section aria-label="The site today" className="grid grid-cols-3 gap-2">
          <Figure
            label="On site"
            value={formatNumber(today.stats.onSite)}
            unit={`/ ${formatNumber(today.stats.rostered)}`}
          />
          <Figure
            label="Hours lost"
            value={today.stats.hoursLost === null ? "—" : formatNumber(today.stats.hoursLost)}
            unit={today.stats.hoursLost === null ? undefined : "h"}
          />
          <Figure label="Open issues" value={formatNumber(today.stats.openIssues)} />
        </section>

        <QuickActions today={today} />

        <Plan today={today} />

        <ApprovalsCard today={today} />

        <section aria-labelledby="deliveries" className="flex flex-col gap-2">
          <h2 id="deliveries" className="text-md font-semibold">
            Deliveries
          </h2>
          {today.deliveries.length === 0 ? (
            <p className="text-md text-ink-3">Nothing on order for this site&rsquo;s store.</p>
          ) : (
            <Card>
              <ul>
                {today.deliveries.map((delivery) => (
                  <li
                    key={delivery.id}
                    className="flex items-start gap-3 border-b border-line px-3.5 py-3 last:border-b-0"
                  >
                    <Truck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-3" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{delivery.summary}</div>
                      <div className="text-sm text-ink-3">
                        <span className="font-mono">{delivery.code}</span> · {delivery.supplier}
                      </div>
                    </div>
                    <span className="shrink-0 text-sm text-ink-2">
                      {delivery.expectedOn ? formatDate(delivery.expectedOn, "short") : "No date"}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </main>
    </>
  );
}

function Figure({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
      <div className="text-xs text-ink-3">{label}</div>
      <div className="text-xl font-semibold tabular-nums">
        {value}
        {unit && <span className="text-sm font-medium text-ink-3"> {unit}</span>}
      </div>
    </div>
  );
}

function ClockCard({ today }: { today: FieldToday }) {
  const clock = useToggleClock();
  const { inAt, outAt, site } = today.clock;
  const clockedIn = Boolean(inAt && !outAt);
  const title = clockedIn
    ? `On site since ${formatTime(inAt!)}`
    : outAt
      ? `Clocked out at ${formatTime(outAt)}`
      : "Not clocked in yet";
  const detail = clockedIn
    ? `At ${site?.name}`
    : outAt
      ? `${site?.name} · clock back in to carry on`
      : `Clock in when you reach ${today.site.name}`;

  return (
    <Card className="flex flex-col gap-3 p-3.5">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-lg border border-line-strong",
            clockedIn ? "text-success" : "text-ink-3",
          )}
        >
          <MapPin className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="font-semibold">{title}</div>
          <div className="text-sm text-ink-3">{detail}</div>
        </div>
      </div>
      <Button
        className="w-full"
        loading={clock.isPending}
        onClick={() =>
          clock.mutate(today.site.id, {
            onSuccess: (next) =>
              toast.success(
                next.outAt
                  ? `Clocked out at ${formatTime(next.outAt)}`
                  : `Clocked in at ${next.site?.name}`,
              ),
            onError: (error) =>
              toast.error("Your clock-in wasn't recorded", {
                description: refusedWith(error, "Try again."),
              }),
          })
        }
      >
        {clockedIn ? "Clock out" : `Clock in at ${today.site.name}`}
      </Button>
    </Card>
  );
}

function QuickActions({ today }: { today: FieldToday }) {
  const [requesting, setRequesting] = useState(false);
  const [reporting, setReporting] = useState(false);
  useLayoutEffect(
    () => () => {
      setRequesting(false);
      setReporting(false);
    },
    [],
  );
  const action =
    "flex min-h-16 flex-col items-start justify-center gap-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left text-md font-medium transition-colors hover:bg-hover";
  return (
    <section aria-label="Quick actions" className="grid grid-cols-2 gap-2">
      <Link href="/field/report" className={action}>
        <ClipboardPen aria-hidden="true" className="size-4.5 text-ink-3" />
        Daily report
      </Link>
      <button type="button" className={action} onClick={() => setRequesting(true)}>
        <PackagePlus aria-hidden="true" className="size-4.5 text-ink-3" />
        Request materials
      </button>
      <button type="button" className={action} onClick={() => setReporting(true)}>
        <TriangleAlert aria-hidden="true" className="size-4.5 text-ink-3" />
        Report an issue
      </button>
      <SitePhoto today={today} className={action} />
      <RequestMaterialsDialog open={requesting} onOpenChange={setRequesting} today={today} />
      <IssueDialog open={reporting} onOpenChange={setReporting} today={today} />
    </section>
  );
}

/** A photo straight from the camera, filed in the site's documents. */
function SitePhoto({ today, className }: { today: FieldToday; className: string }) {
  const queryClient = useQueryClient();
  const upload = useUpload();
  const input = useRef<HTMLInputElement>(null);

  const send = async (file: File | undefined) => {
    if (!file) return;
    const folders = await queryClient.fetchQuery(documentQueries.folders());
    const folder =
      folders.find(
        (entry) => entry.project?.id === today.site.id && entry.name === "Site reports",
      ) ?? folders.find((entry) => entry.project?.id === today.site.id && entry.parentId === null);
    if (!folder) {
      toast.error("This site has no documents folder yet");
      return;
    }
    upload.mutate(
      {
        folderId: folder.id,
        name: `Site photo, ${formatDate(new Date())}`,
        fileName: file.name,
        content: await readAsBase64(file),
      },
      {
        onSuccess: (document) =>
          toast.success("Photo filed", { description: `${document.code} in ${folder.name}.` }),
        onError: (error) =>
          toast.error("The photo wasn't filed", { description: refusedWith(error, "Try again.") }),
      },
    );
    if (input.current) input.current.value = "";
  };

  return (
    <label className={cn(className, "cursor-pointer", upload.isPending && "opacity-60")}>
      <Camera aria-hidden="true" className="size-4.5 text-ink-3" />
      {upload.isPending ? "Filing photo…" : "Site photo"}
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(event) => void send(event.target.files?.[0])}
      />
    </label>
  );
}

function Plan({ today }: { today: FieldToday }) {
  const toggle = useToggleTask(today.site.id);
  const add = useAddTask();
  const [label, setLabel] = useState("");
  const done = today.plan.filter((task) => task.done).length;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!label.trim()) return;
    add.mutate(
      { siteId: today.site.id, label: label.trim() },
      {
        onSuccess: () => setLabel(""),
        onError: (error) =>
          toast.error("It wasn't added", { description: refusedWith(error, "Try again.") }),
      },
    );
  };

  return (
    <section aria-labelledby="plan" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="plan" className="text-md font-semibold">
          Today&rsquo;s plan
        </h2>
        {today.plan.length > 0 && (
          <span className="text-sm text-ink-3 tabular-nums">
            {done} of {today.plan.length} done
          </span>
        )}
      </div>
      <Card>
        <ul>
          {today.plan.map((task) => (
            <li key={task.id} className="border-b border-line last:border-b-0">
              <label className="flex min-h-12 items-center gap-3 px-3.5 py-2.5">
                <Checkbox
                  checked={task.done}
                  onCheckedChange={() =>
                    toggle.mutate(task.id, {
                      onError: () =>
                        toast.error("That wasn't saved", { description: "Try again." }),
                    })
                  }
                />
                <span className={cn("flex-1 text-md", task.done && "text-ink-3 line-through")}>
                  {task.label}
                </span>
                {task.when && <span className="text-sm text-ink-3">{task.when}</span>}
              </label>
            </li>
          ))}
        </ul>
        <form onSubmit={submit} className="flex gap-2 border-t border-line p-2.5">
          <label className="sr-only" htmlFor="new-task">
            Add to today&rsquo;s plan
          </label>
          <Input
            id="new-task"
            value={label}
            maxLength={120}
            placeholder="Add to today's plan"
            onChange={(event) => setLabel(event.target.value)}
          />
          <Button
            type="submit"
            size="icon"
            aria-label="Add"
            loading={add.isPending}
            disabled={!label.trim()}
          >
            {!add.isPending && <Plus />}
          </Button>
        </form>
      </Card>
    </section>
  );
}

function ApprovalsCard({ today }: { today: FieldToday }) {
  const { drawings, materials, timesheets, orders } = today.approvals;
  const total = drawings + materials + timesheets + orders;
  const parts = [
    drawings && formatCount(drawings, "drawing"),
    materials && formatCount(materials, "material request"),
    timesheets && formatCount(timesheets, "timesheet"),
    orders && formatCount(orders, "order"),
  ].filter(Boolean);
  return (
    <Link
      href="/field/approvals"
      className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3.5 transition-colors hover:bg-hover"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-lg border border-line-strong text-accent"
      >
        <Stamp className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">
          {total === 0
            ? "Nothing waiting for you"
            : `${formatCount(total, "item needs", "items need")} your approval`}
        </div>
        {parts.length > 0 && <div className="text-sm text-ink-3">{parts.join(" · ")}</div>}
      </div>
      <ChevronRight aria-hidden="true" className="size-4 text-ink-3" />
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Request materials, and report an issue
// ---------------------------------------------------------------------------

function RequestMaterialsDialog({
  open,
  onOpenChange,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: FieldToday;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request materials</DialogTitle>
          <DialogDescription>
            For {today.site.name}. It goes to the project manager to approve.
          </DialogDescription>
        </DialogHeader>
        <QueryBoundary
          fallback={
            <DialogBody>
              <Skeleton className="h-40" />
            </DialogBody>
          }
        >
          <RequestForm today={today} onDone={() => onOpenChange(false)} />
        </QueryBoundary>
      </DialogContent>
    </Dialog>
  );
}

function RequestForm({ today, onDone }: { today: FieldToday; onDone: () => void }) {
  const [{ data: items }] = useSuspenseQueries({ queries: [inventoryQueries.items()] });
  const request = useRequestMaterials();
  const todayIso = toISODate(new Date());
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [neededBy, setNeededBy] = useState(todayIso);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const item = items.find((entry) => entry.id === itemId);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = {
      itemId: itemId ? undefined : "Choose what's needed.",
      quantity: parseNumber(quantity) ? undefined : "Enter how many.",
      neededBy: neededBy && neededBy >= todayIso ? undefined : "Pick today or a later day.",
    };
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    request.mutate(
      {
        projectId: today.site.id,
        itemId,
        quantity: parseNumber(quantity) ?? 0,
        neededBy,
        ...(note.trim() && { note: note.trim() }),
      },
      {
        onSuccess: (sent) => {
          onDone();
          toast.success(`${sent.code} sent for approval`, {
            description: `${sent.item.name} × ${formatNumber(sent.quantity)} ${sent.item.unit}`,
          });
        },
        onError: (error) => setRefusal(refusedWith(error, "It wasn't sent. Try again.")),
      },
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="What's needed" required error={errors.itemId}>
          <Select
            value={itemId}
            onChange={(event) => {
              setItemId(event.target.value);
              setErrors((c) => ({ ...c, itemId: undefined }));
            }}
          >
            <option value="" disabled>
              Choose an item
            </option>
            {items.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="How many" required error={errors.quantity}>
            <NumberInput
              value={quantity}
              decimals={2}
              suffix={item?.unit}
              onValueChange={(value) => {
                setQuantity(value);
                setErrors((c) => ({ ...c, quantity: undefined }));
              }}
            />
          </Field>
          <Field label="Needed by" required error={errors.neededBy}>
            <Input
              type="date"
              min={todayIso}
              value={neededBy}
              onChange={(event) => setNeededBy(event.target.value)}
            />
          </Field>
        </div>
        <Field label="What it's for">
          <Input
            value={note}
            maxLength={200}
            placeholder="Plastering, levels 1 to 2"
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="It wasn't sent">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={request.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={request.isPending}>
          Send request
        </Button>
      </DialogFooter>
    </form>
  );
}

const SEVERITIES: { value: IssueSeverity; label: string }[] = [
  { value: "high", label: "High: stop work or safety" },
  { value: "medium", label: "Medium: needs sorting this week" },
  { value: "low", label: "Low: when there's time" },
];

function IssueDialog({
  open,
  onOpenChange,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: FieldToday;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report an issue</DialogTitle>
          <DialogDescription>
            On {today.site.name}. It goes on the project&rsquo;s open issues.
          </DialogDescription>
        </DialogHeader>
        <IssueForm today={today} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function IssueForm({ today, onDone }: { today: FieldToday; onDone: () => void }) {
  const queryClient = useQueryClient();
  const log = useLogIssue(today.site.id);
  const [severity, setSeverity] = useState<IssueSeverity>("medium");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Say what's wrong.");
      return;
    }
    log.mutate(
      { severity, title: title.trim(), ...(detail.trim() && { description: detail.trim() }) },
      {
        onSuccess: (issue) => {
          onDone();
          void queryClient.invalidateQueries({ queryKey: fieldQueries.all() });
          toast.success("Issue reported", { description: issue.title });
        },
        onError: (failure) => setError(refusedWith(failure, "It wasn't reported. Try again.")),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="What's wrong" required error={error ?? undefined}>
          <Input
            value={title}
            maxLength={120}
            placeholder="Scaffold tie missing, level 5 east"
            onChange={(event) => {
              setTitle(event.target.value);
              setError(null);
            }}
          />
        </Field>
        <Field label="How serious">
          <Select
            value={severity}
            onChange={(event) => setSeverity(event.target.value as IssueSeverity)}
          >
            {SEVERITIES.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Detail">
          <Textarea
            value={detail}
            maxLength={500}
            onChange={(event) => setDetail(event.target.value)}
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={log.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={log.isPending}>
          Report issue
        </Button>
      </DialogFooter>
    </form>
  );
}
