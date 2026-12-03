"use client";

import { QueryBoundary } from "@/components/data/query-boundary";
import { useProjectId } from "@/components/projects/project-link";
import { NoReports, SiteReportComposer, SiteReportItem } from "@/components/projects/site-reports";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/format";
import { useProject, useSiteReports } from "@/lib/queries/projects";

/** Post a report from site, and every report the project has had, newest first. */
export function ProjectReports() {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Post a report</CardTitle>
          <CardDescription>A few lines and some photos is plenty</CardDescription>
        </CardHeader>
        <CardContent>
          <QueryBoundary fallback={<ListSkeleton rows={1} />}>
            <Composer />
          </QueryBoundary>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Reports from site</CardTitle>
          <CardDescription>Newest first</CardDescription>
        </CardHeader>
        <QueryBoundary fallback={<ListSkeleton rows={4} />}>
          <History />
        </QueryBoundary>
      </Card>
    </div>
  );
}

function Composer() {
  const { data: project } = useProject(useProjectId());
  if (project.status === "completed") {
    return <p className="text-md text-ink-3">{project.name} has been handed over.</p>;
  }
  return <SiteReportComposer projectId={project.id} />;
}

/** A page of ten at a time, with Load more: a busy site reports most days for years. */
function History() {
  const projectId = useProjectId();
  const { data: project } = useProject(projectId);
  const reports = useSiteReports(projectId);
  const items = reports.data.pages.flatMap((page) => page.items);
  const total = reports.data.pages[0]?.total ?? 0;
  const now = new Date();

  if (items.length === 0) return <NoReports site={project.name} />;

  return (
    <CardContent className="flex flex-col gap-4">
      <ol className="flex flex-col divide-y divide-line">
        {items.map((report) => (
          <li key={report.id} className="py-4 first:pt-0 last:pb-0">
            <SiteReportItem report={report} now={now} />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <p className="text-sm text-ink-3 tabular-nums">
          {formatNumber(items.length)} of {formatNumber(total)}
        </p>
        {reports.hasNextPage && (
          <Button
            size="sm"
            disabled={reports.isFetchingNextPage}
            onClick={() => void reports.fetchNextPage()}
          >
            {reports.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        )}
      </div>
    </CardContent>
  );
}
