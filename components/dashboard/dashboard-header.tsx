"use client";

import { QueryBoundary } from "@/components/data/query-boundary";
import { BrowserOnly } from "@/components/ui/browser-only";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCount, formatDate, formatGreeting } from "@/lib/format";
import { useDashboardSummary } from "@/lib/queries/dashboard";
import { useCurrentUser } from "@/lib/queries/me";

/**
 * "Good morning, Adaeze" over today's date. Both depend on the clock (and the
 * name on the API), so each is its own browser-only piece with a skeleton.
 * What to do next is in the quick actions under it.
 */
export function DashboardHeader() {
  return (
    <PageHeader
      eyebrow={
        <BrowserOnly fallback={<Skeleton className="h-4.5 w-48" />}>
          <Today />
        </BrowserOnly>
      }
      title={
        <QueryBoundary
          fallback={<Skeleton className="h-7.5 w-72 max-w-full" />}
          errorFallback={() => "Dashboard"}
        >
          <Greeting />
        </QueryBoundary>
      }
      description={
        <QueryBoundary
          fallback={<Skeleton className="h-5 w-80 max-w-full" />}
          errorFallback={() => "Where things stand across your sites."}
        >
          <SitesSummary />
        </QueryBoundary>
      }
    />
  );
}

function Today() {
  return formatDate(new Date(), "full");
}

function Greeting() {
  const { data: user } = useCurrentUser();
  const firstName = user.name.split(" ")[0] ?? user.name;
  return `${formatGreeting(new Date())}, ${firstName}`;
}

function SitesSummary() {
  const { data } = useDashboardSummary();
  return `Here's where things stand across ${formatCount(data.sites.active, "active site")}.`;
}
