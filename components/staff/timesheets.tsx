"use client";

import { Check, CheckCheck, MessageSquareWarning } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { ConfirmDecisionDialog } from "@/components/approvals/decision";
import { QueryBoundary } from "@/components/data/query-boundary";
import { LIMITS } from "@/components/staff/staff-rules";
import { TIMESHEET_STATUS } from "@/components/staff/staff-status";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { TableSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { Timesheet } from "@/lib/api/types";
import {
  formatCount,
  formatDateParts,
  formatDateTime,
  formatMoney,
  formatMoneyCompact,
  formatNumber,
} from "@/lib/format";
import {
  useApprovePendingTimesheets,
  useTimesheetDecision,
  useTimesheets,
} from "@/lib/queries/staff";

const DAY_MS = 86_400_000;

/** "2–8 Nov", or "26 Oct – 1 Nov" across a month's end. */
function weekRange(weekOf: string): string {
  const start = formatDateParts(weekOf);
  const end = formatDateParts(Date.parse(`${weekOf}T12:00:00Z`) + 6 * DAY_MS);
  return start.month === end.month
    ? `${start.day}–${end.day} ${end.month}`
    : `${start.day} ${start.month} – ${end.day} ${end.month}`;
}

const hours = (value: number) => `${formatNumber(value)} h`;

const refusedWith = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

/** The Timesheets tab: last week's hours by crew, to approve or query. */
export function Timesheets() {
  return (
    <QueryBoundary
      fallback={
        <Card>
          <TableSkeleton rows={7} columns={6} />
        </Card>
      }
    >
      <TimesheetList />
    </QueryBoundary>
  );
}

type Asking = { timesheet: Timesheet; action: "approve" | "query" } | null;

/*
 * The dialogs live here, not in the rows: a decision turns a row's buttons
 * into a badge, and a dialog inside them would unmount before the answer
 * landed (no toast, and it would never close).
 */
function TimesheetList() {
  const { data: timesheets } = useTimesheets();
  const decide = useTimesheetDecision();
  const [asking, setAsking] = useState<Asking>(null);
  const [approvingAll, setApprovingAll] = useState(false);
  // What "Approve all" is asking about, held while its dialog closes.
  const [allWaiting, setAllWaiting] = useState<Timesheet[]>([]);
  useLayoutEffect(
    () => () => {
      setAsking(null);
      setApprovingAll(false);
    },
    [],
  );

  const waiting = timesheets.filter((sheet) => sheet.status === "pending");
  const weekOf = timesheets[0]?.weekOf;
  const total = timesheets.reduce((sum, sheet) => sum + sheet.labourCost, 0);

  const approve = (timesheet: Timesheet) =>
    decide.mutate(
      { id: timesheet.id, action: "approve" },
      {
        onSuccess: (saved) => {
          setAsking(null);
          toast.success(`${saved.title} approved`, {
            description: `${formatMoney(saved.labourCost)} of labour at ${saved.site.name}.`,
          });
        },
        onError: (error) => {
          setAsking(null);
          toast.error(`${timesheet.title} wasn't approved`, {
            description: refusedWith(error, "Something went wrong. Try again."),
          });
        },
      },
    );

  if (timesheets.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<CheckCheck />}
          title="No timesheets yet"
          description="Foremen submit their crews' hours from site at the end of each week."
        />
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Timesheets{weekOf && ` · week of ${weekRange(weekOf)}`}</CardTitle>
        <CardDescription>
          Overtime is paid at 1.5 times the hourly rate.{" "}
          {formatCount(timesheets.length, "timesheet")}, {formatMoneyCompact(total)} of labour
          {waiting.length > 0 && `, ${waiting.length} waiting`}.
        </CardDescription>
        <CardAction>
          <Button
            size="sm"
            disabled={waiting.length === 0}
            onClick={() => {
              setAllWaiting(waiting);
              setApprovingAll(true);
            }}
          >
            <CheckCheck />
            Approve all pending
          </Button>
        </CardAction>
      </CardHeader>

      <ul className="md:hidden">
        {timesheets.map((sheet) => (
          <li key={sheet.id} className="flex flex-col gap-1.5 border-t border-line px-4.5 py-3.5">
            <span className="flex items-start justify-between gap-3">
              <span className="font-medium">{sheet.title}</span>
              <span className="font-medium tabular-nums">
                {formatMoneyCompact(sheet.labourCost)}
              </span>
            </span>
            <span className="text-sm text-ink-3">
              {sheet.site.name} · {hours(sheet.regularHours)} + {hours(sheet.overtimeHours)}{" "}
              overtime
            </span>
            <Decision
              sheet={sheet}
              pending={decide.isPending && decide.variables?.id === sheet.id}
              onAsk={setAsking}
            />
          </li>
        ))}
      </ul>

      <Table className="min-w-200 max-md:hidden">
        <TableHeader>
          <TableRow>
            <TableHead>Crew or person</TableHead>
            <TableHead>Site</TableHead>
            <TableHead numeric>Regular</TableHead>
            <TableHead numeric>Overtime</TableHead>
            <TableHead numeric>Labour cost</TableHead>
            <TableHead className="text-right">Decision</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {timesheets.map((sheet) => (
            <TableRow key={sheet.id}>
              <TableCell className="py-2.5">
                <div className="font-medium">{sheet.title}</div>
                <div className="text-sm text-ink-3">Submitted by {sheet.submittedBy.name}</div>
              </TableCell>
              <TableCell className="text-ink-2">{sheet.site.name}</TableCell>
              <TableCell numeric>{hours(sheet.regularHours)}</TableCell>
              <TableCell numeric>{hours(sheet.overtimeHours)}</TableCell>
              <TableCell numeric className="font-medium">
                <span title={`${formatMoney(sheet.hourlyRate)} an hour`}>
                  {formatMoney(sheet.labourCost)}
                </span>
              </TableCell>
              <TableCell>
                <div className="flex justify-end">
                  <Decision
                    sheet={sheet}
                    pending={decide.isPending && decide.variables?.id === sheet.id}
                    onAsk={setAsking}
                  />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {asking?.action === "approve" && (
        <ConfirmDecisionDialog
          open
          onOpenChange={(open) => !open && setAsking(null)}
          decision="approve"
          code={asking.timesheet.title}
          description={`${asking.timesheet.site.name} · week of ${weekRange(asking.timesheet.weekOf)}`}
          consequence={`${formatMoney(asking.timesheet.labourCost)} of labour (${hours(
            asking.timesheet.regularHours,
          )} regular, ${hours(asking.timesheet.overtimeHours)} overtime) goes against the site's budget for payroll.`}
          pending={decide.isPending}
          onConfirm={() => approve(asking.timesheet)}
        />
      )}
      <QueryDialog
        timesheet={asking?.action === "query" ? asking.timesheet : null}
        onClose={() => setAsking(null)}
        decide={decide}
      />
      <ApproveAllDialog open={approvingAll} onOpenChange={setApprovingAll} waiting={allWaiting} />
    </Card>
  );
}

/** Query and Approve while it's waiting; afterwards, what was decided. */
function Decision({
  sheet,
  pending,
  onAsk,
}: {
  sheet: Timesheet;
  pending: boolean;
  onAsk: (asking: Asking) => void;
}) {
  if (sheet.status !== "pending") {
    const status = TIMESHEET_STATUS[sheet.status];
    return (
      <span className="flex flex-col items-start gap-1 md:items-end">
        <Badge tone={status.tone}>{status.label}</Badge>
        <span className="text-sm text-ink-3">
          {sheet.status === "queried" && sheet.query ? `“${sheet.query}”` : sheet.decidedBy?.name}
          {sheet.decidedAt && ` · ${formatDateTime(sheet.decidedAt)}`}
        </span>
      </span>
    );
  }
  return (
    <span className="flex gap-2">
      <Button
        size="sm"
        disabled={pending}
        onClick={() => onAsk({ timesheet: sheet, action: "query" })}
      >
        <MessageSquareWarning />
        Query
      </Button>
      <Button
        size="sm"
        loading={pending}
        onClick={() => onAsk({ timesheet: sheet, action: "approve" })}
      >
        {!pending && <Check />}
        Approve
      </Button>
    </span>
  );
}

function QueryDialog({
  timesheet,
  onClose,
  decide,
}: {
  timesheet: Timesheet | null;
  onClose: () => void;
  decide: ReturnType<typeof useTimesheetDecision>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Keep showing the last timesheet while the dialog closes.
  const [shown, setShown] = useState(timesheet);
  if (timesheet && timesheet.id !== shown?.id) {
    setShown(timesheet);
    setReason("");
    setError(null);
  }

  const send = () => {
    if (!timesheet) return;
    if (!reason.trim()) {
      setError("Say what's wrong, so the foreman can put it right.");
      return;
    }
    decide.mutate(
      { id: timesheet.id, action: "query", reason: reason.trim() },
      {
        onSuccess: (saved) => {
          onClose();
          toast.success(`${saved.title} queried`, {
            description: `${saved.submittedBy.name} will see why.`,
          });
        },
        onError: (failure) => setError(refusedWith(failure, "It wasn't queried. Try again.")),
      },
    );
  };

  return (
    <Dialog
      open={Boolean(timesheet)}
      onOpenChange={(open) => !open && !decide.isPending && onClose()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Query {shown?.title}?</DialogTitle>
          <DialogDescription>
            It goes back to {shown?.submittedBy.name} with your question, and isn&rsquo;t paid until
            it&rsquo;s resubmitted.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field
            label="What's wrong"
            required
            error={error ?? undefined}
            hint={`${reason.length} of ${LIMITS.query} characters`}
          >
            <Textarea
              value={reason}
              maxLength={LIMITS.query}
              placeholder="Overtime on Saturday wasn't authorised"
              onChange={(event) => {
                setReason(event.target.value);
                setError(null);
              }}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={decide.isPending}>Cancel</Button>
          </DialogClose>
          <Button variant="primary" loading={decide.isPending} onClick={send}>
            Send query
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ApproveAllDialog({
  open,
  onOpenChange,
  waiting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  waiting: Timesheet[];
}) {
  const approveAll = useApprovePendingTimesheets();
  const [refusal, setRefusal] = useState<string | null>(null);
  const total = waiting.reduce((sum, sheet) => sum + sheet.labourCost, 0);

  const confirm = () => {
    setRefusal(null);
    approveAll.mutate(undefined, {
      onSuccess: (approved) => {
        onOpenChange(false);
        toast.success(`${formatCount(approved.length, "timesheet")} approved`, {
          description: `${formatMoney(approved.reduce((sum, sheet) => sum + sheet.labourCost, 0))} of labour.`,
        });
      },
      onError: (error) => setRefusal(refusedWith(error, "Nothing was approved. Try again.")),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !approveAll.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Approve {formatCount(waiting.length, "timesheet")}?</DialogTitle>
          <DialogDescription>Everything still waiting, in one go.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ul className="flex flex-col gap-1.5 text-md">
            {waiting.map((sheet) => (
              <li key={sheet.id} className="flex justify-between gap-4">
                <span className="min-w-0 truncate">{sheet.title}</span>
                <span className="tabular-nums">{formatMoney(sheet.labourCost)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-4 border-t border-line pt-1.5 font-semibold">
              <span>Labour</span>
              <span className="tabular-nums">{formatMoney(total)}</span>
            </li>
          </ul>
          <p className="text-md text-ink-2">
            It goes against each site&rsquo;s budget for payroll. This can&apos;t be undone.
          </p>
          {refusal && (
            <Alert tone="danger" role="alert" title="Nothing was approved">
              {refusal}
            </Alert>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={approveAll.isPending}>Cancel</Button>
          </DialogClose>
          <Button variant="primary" loading={approveAll.isPending} onClick={confirm}>
            Approve {formatCount(waiting.length, "timesheet")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
