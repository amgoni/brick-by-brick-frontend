"use client";

import { QueryBoundary } from "@/components/data/query-boundary";
import { REPORT_COMPOSER_ID } from "@/components/dashboard/quick-actions";
import { NoReports, SiteReportComposer, SiteReportItem } from "@/components/projects/site-reports";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { useLatestSiteReports } from "@/lib/queries/projects";

/**
 * Reports from site, right on the dashboard: post one (a few lines and some
 * photos, as on WhatsApp) and read the latest from every site.
 */
export function SiteReportsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reports from site</CardTitle>
        <CardDescription>What happened today, in a few lines and some photos</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div id={REPORT_COMPOSER_ID}>
          <QueryBoundary fallback={<Skeleton className="h-36" />}>
            <SiteReportComposer primary />
          </QueryBoundary>
        </div>
        <QueryBoundary fallback={<ListSkeleton rows={3} />}>
          <Latest />
        </QueryBoundary>
      </CardContent>
    </Card>
  );
}

function Latest() {
  const { data } = useLatestSiteReports({ limit: 3 });
  const now = new Date();
  if (data.items.length === 0) return <NoReports />;
  return (
    <section aria-label="Latest reports" className="border-t border-line pt-4">
      <ol className="flex flex-col divide-y divide-line">
        {data.items.map((report) => (
          <li key={report.id} className="py-4 first:pt-0 last:pb-0">
            <SiteReportItem report={report} showProject now={now} />
          </li>
        ))}
      </ol>
    </section>
  );
}
