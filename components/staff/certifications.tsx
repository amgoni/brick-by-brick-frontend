"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { BadgeCheck, BellRing, Plus, RefreshCw } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  emptyCertification,
  hasErrors,
  LIMITS,
  toCertificationInput,
  validateCertification,
  type CertificationDraft,
} from "@/components/staff/staff-rules";
import { certificationState, RENEWAL_WINDOW_DAYS } from "@/components/staff/staff-status";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { Certification } from "@/lib/api/types";
import { formatCount, formatDate, toISODate } from "@/lib/format";
import {
  staffQueries,
  useCertifications,
  useRecordCertification,
  useSendReminders,
} from "@/lib/queries/staff";

/** The Certifications tab: who holds what, and what needs renewing. */
export function Certifications() {
  return (
    <QueryBoundary
      fallback={
        <Card>
          <TableSkeleton rows={8} columns={4} />
        </Card>
      }
    >
      <CertificationList />
    </QueryBoundary>
  );
}

/** Open/closed, reset when the page is hidden (it stays mounted after you leave). */
function useOpen() {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => () => setOpen(false), []);
  return [open, setOpen] as const;
}

function CertificationList() {
  const { data: certifications } = useCertifications();
  const remind = useSendReminders();
  const [recording, setRecording] = useOpen();
  // A renewal starts the form on the holder and the certificate.
  const [renewing, setRenewing] = useState<Certification | null>(null);
  const now = new Date();
  const due = certifications.filter((entry) => certificationState(entry, now).attention);

  const sendReminders = () =>
    remind.mutate(undefined, {
      onSuccess: ({ certifications: reminded }) => {
        const people = new Set(reminded.map((entry) => entry.person.id)).size;
        toast.success(`Reminders sent to ${formatCount(people, "person", "people")}`, {
          description: `${formatCount(reminded.length, "certificate")} expired or due in the next ${RENEWAL_WINDOW_DAYS} days.`,
        });
      },
      onError: (error) =>
        toast.error("No reminders were sent", {
          description:
            error instanceof ApiError ? error.message : "Something went wrong. Try again.",
        }),
    });

  const openForm = (renewal: Certification | null) => {
    setRenewing(renewal);
    setRecording(true);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Certifications &amp; licences</CardTitle>
        <CardDescription>
          People can&rsquo;t be rostered onto work their certificates don&rsquo;t cover.
          {due.length > 0 && ` ${formatCount(due.length, "needs", "need")} renewing.`}
        </CardDescription>
        <CardAction className="flex flex-wrap gap-2">
          <Button
            size="sm"
            loading={remind.isPending}
            disabled={due.length === 0}
            onClick={sendReminders}
          >
            {!remind.isPending && <BellRing />}
            Send reminders
          </Button>
          <Button size="sm" onClick={() => openForm(null)}>
            <Plus />
            Record certificate
          </Button>
        </CardAction>
      </CardHeader>

      {certifications.length === 0 ? (
        <EmptyState
          icon={<BadgeCheck />}
          title="No certificates on file"
          description="Record each person's tickets and licences, and when they expire."
        />
      ) : (
        <>
          <ul className="md:hidden">
            {certifications.map((entry) => {
              const state = certificationState(entry, now);
              return (
                <li key={entry.id} className="flex flex-col gap-1 border-t border-line px-4.5 py-3">
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-medium">{entry.person.name}</span>
                    <Badge tone={state.tone}>{state.label}</Badge>
                  </span>
                  <span className="text-sm text-ink-2">{entry.name}</span>
                  <span className="flex items-center justify-between gap-3 text-sm text-ink-3">
                    <Expiry entry={entry} />
                    {state.attention && (
                      <Button size="sm" variant="ghost" onClick={() => openForm(entry)}>
                        Renew
                      </Button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>

          <Table className="min-w-180 max-md:hidden">
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Certificate</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Renew</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {certifications.map((entry) => {
                const state = certificationState(entry, now);
                return (
                  <TableRow key={entry.id}>
                    <TableCell className="font-medium">{entry.person.name}</TableCell>
                    <TableCell>{entry.name}</TableCell>
                    <TableCell className="text-ink-2">
                      <Expiry entry={entry} />
                    </TableCell>
                    <TableCell>
                      <Badge tone={state.tone}>{state.label}</Badge>
                    </TableCell>
                    <TableCell className="w-24 text-right">
                      {state.attention && (
                        <Button size="sm" variant="ghost" onClick={() => openForm(entry)}>
                          <RefreshCw />
                          Renew
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </>
      )}

      <Dialog open={recording} onOpenChange={setRecording}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{renewing ? "Renew a certificate" : "Record a certificate"}</DialogTitle>
            <DialogDescription>
              {renewing
                ? `${renewing.person.name}'s ${renewing.name}, with its new expiry date.`
                : "A ticket or licence someone holds. One they already hold under the same name is renewed."}
            </DialogDescription>
          </DialogHeader>
          <QueryBoundary fallback={<FormSkeleton />}>
            <CertificationForm renewing={renewing} onDone={() => setRecording(false)} />
          </QueryBoundary>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** "9 Nov 2026", "No expiry", and when its holder was last reminded. */
function Expiry({ entry }: { entry: Certification }) {
  return (
    <span className="flex flex-col">
      <span className="tabular-nums">
        {entry.expiresOn ? formatDate(entry.expiresOn) : "No expiry"}
      </span>
      {entry.remindedAt && (
        <span className="text-sm text-ink-3">Reminded {formatDate(entry.remindedAt, "short")}</span>
      )}
    </span>
  );
}

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-5">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-control" />
        </div>
      ))}
    </div>
  );
}

function CertificationForm({
  renewing,
  onDone,
}: {
  renewing: Certification | null;
  onDone: () => void;
}) {
  const [{ data: people }] = useSuspenseQueries({ queries: [staffQueries.directory()] });
  const record = useRecordCertification();
  const today = toISODate(new Date());
  const [draft, setDraft] = useState<CertificationDraft>(
    emptyCertification(renewing?.person.id, renewing?.name),
  );
  const [errors, setErrors] = useState<Partial<Record<keyof CertificationDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const update = <K extends keyof CertificationDraft>(key: K, value: CertificationDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateCertification(draft, { today });
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    record.mutate(toCertificationInput(draft), {
      onSuccess: (saved) => {
        onDone();
        toast.success(`${saved.person.name}: ${saved.name} recorded`, {
          description: saved.expiresOn
            ? `Valid to ${formatDate(saved.expiresOn)}.`
            : "It doesn't expire.",
        });
      },
      onError: (error) =>
        setRefusal(error instanceof ApiError ? error.message : "Nothing was recorded. Try again."),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="Who holds it" required error={errors.personId}>
          <Select
            value={draft.personId}
            disabled={Boolean(renewing)}
            onChange={(event) => update("personId", event.target.value)}
          >
            <option value="" disabled>
              Choose a person
            </option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · {person.role}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Certificate or licence" required error={errors.name}>
          <Input
            value={draft.name}
            maxLength={LIMITS.certificate}
            readOnly={Boolean(renewing)}
            placeholder="Working at height"
            onChange={(event) => update("name", event.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2.5 text-md">
          <Checkbox
            checked={!draft.expires}
            onCheckedChange={(checked) => update("expires", checked !== true)}
          />
          It doesn&rsquo;t expire
        </label>
        {draft.expires && (
          <Field label="Expires on" required error={errors.expiresOn}>
            <Input
              type="date"
              min={today}
              value={draft.expiresOn}
              onChange={(event) => update("expiresOn", event.target.value)}
            />
          </Field>
        )}
        {refusal && (
          <Alert tone="danger" role="alert" title="Nothing was recorded">
            {refusal}
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={record.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={record.isPending}>
          {renewing ? "Renew" : "Record"}
        </Button>
      </DialogFooter>
    </form>
  );
}
