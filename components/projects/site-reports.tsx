"use client";

import { ClipboardList } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  AttachButton,
  AttachmentList,
  PendingFiles,
  useAttachments,
} from "@/components/files/attachments";
import { projectHref } from "@/components/projects/project-link";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { SiteReport } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { usePostSiteReport, useProjects } from "@/lib/queries/projects";

/*
 * Reports from site, as quick as a WhatsApp message: a few words, photos,
 * documents, or all three. Posted from the dashboard or a project's Reports
 * tab; read on the project, newest first.
 */

/** As long as the server takes. */
const MAX_REPORT = 2000;

interface SiteReportComposerProps {
  /** The project it's for. Left out, the composer asks which site. */
  projectId?: string;
  /** The screen's one primary action: the dashboard's is posting a report. */
  primary?: boolean;
}

/** Posts a report. Fetches the sites to choose from when it isn't given one, so render it in a QueryBoundary. */
export function SiteReportComposer({ projectId, primary }: SiteReportComposerProps) {
  return projectId ? (
    <ReportForm projectId={projectId} primary={primary} />
  ) : (
    <ReportFormWithSites primary={primary} />
  );
}

function ReportFormWithSites({ primary }: { primary?: boolean }) {
  const { data: projects } = useProjects();
  // Reports come from sites that aren't handed over yet; active ones first.
  const sites = projects
    .filter((project) => project.status !== "completed")
    .sort(
      (a, b) =>
        Number(b.status === "active") - Number(a.status === "active") ||
        a.name.localeCompare(b.name),
    );
  return <ReportForm sites={sites} primary={primary} />;
}

function ReportForm({
  projectId,
  sites,
  primary,
}: {
  projectId?: string;
  sites?: { id: string; name: string }[];
  primary?: boolean;
}) {
  const post = usePostSiteReport();
  const attachments = useAttachments();
  const [site, setSite] = useState(projectId ?? "");
  const [body, setBody] = useState("");
  const [siteError, setSiteError] = useState<string | undefined>();
  const [refusal, setRefusal] = useState<string | null>(null);

  const empty = !body.trim() && attachments.uploadIds.length === 0;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    if (!site) {
      setSiteError("Choose the site it's from.");
      return;
    }
    if (empty || attachments.uploading) return;
    post.mutate(
      {
        projectId: site,
        ...(body.trim() && { body: body.trim() }),
        ...(attachments.uploadIds.length > 0 && { uploadIds: attachments.uploadIds }),
      },
      {
        onSuccess: (report) => {
          setBody("");
          attachments.reset();
          if (!projectId) setSite("");
          toast.success(`Report posted to ${report.project.name}`);
        },
        onError: (error) =>
          setRefusal(
            error instanceof ApiError
              ? error.message
              : "The report wasn't posted. Check your connection and try again.",
          ),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {sites && (
        <Field label="Site" error={siteError}>
          <Select
            value={site}
            onChange={(event) => {
              setSite(event.target.value);
              setSiteError(undefined);
            }}
          >
            <option value="" disabled>
              Choose a site
            </option>
            {sites.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Textarea
        aria-label="What happened on site"
        placeholder="What happened on site today? Progress, deliveries, problems…"
        rows={3}
        maxLength={MAX_REPORT}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      <PendingFiles attachments={attachments} />
      {refusal && <Alert tone="danger">{refusal}</Alert>}
      <div className="flex items-center justify-between gap-2">
        <AttachButton attachments={attachments} disabled={post.isPending} label="Photos & files" />
        <Button
          type="submit"
          variant={primary ? "primary" : "outline"}
          disabled={empty || attachments.uploading || post.isPending}
        >
          {post.isPending ? "Posting…" : attachments.uploading ? "Uploading…" : "Post report"}
        </Button>
      </div>
    </form>
  );
}

/** One report: who, when, what they wrote and what they attached. */
export function SiteReportItem({
  report,
  showProject,
  now,
  className,
}: {
  report: SiteReport;
  /** Across projects, each says which site it's from. */
  showProject?: boolean;
  now: Date;
  className?: string;
}) {
  return (
    <article className={cn("flex gap-3", className)}>
      <Avatar name={report.author.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-sm">
          <span className="font-medium">{report.author.name}</span>
          {showProject && (
            <>
              {" "}
              <span className="text-ink-3">at</span>{" "}
              <Link
                href={projectHref(report.project.id, "reports")}
                className="font-medium text-accent hover:underline"
              >
                {report.project.name}
              </Link>
            </>
          )}{" "}
          <span className="text-ink-3">
            · <time dateTime={report.submittedAt}>{formatDateTime(report.submittedAt, now)}</time>
          </span>
        </p>
        {report.body && <p className="text-md whitespace-pre-wrap">{report.body}</p>}
        <AttachmentList files={report.attachments} />
      </div>
    </article>
  );
}

/** Nothing reported yet. */
export function NoReports({ site }: { site?: string }) {
  return (
    <EmptyState
      icon={<ClipboardList />}
      title="No reports yet"
      description={
        site
          ? `Reports from ${site} show here, newest first. Post the first one above.`
          : "Reports from your sites show here, newest first."
      }
    />
  );
}
