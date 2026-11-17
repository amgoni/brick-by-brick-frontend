"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { BrowserOnly } from "@/components/ui/browser-only";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { downloadCsv } from "@/lib/csv";
import { formatCount, formatDate, formatGreeting, toISODate } from "@/lib/format";
import { dashboardQueries, useDashboardSummary } from "@/lib/queries/dashboard";
import { reportQueries } from "@/lib/queries/reports";
import { useCurrentUser } from "@/lib/queries/me";
import { useUiStore } from "@/store/ui.store";

/**
 * "Good morning, Adaeze" over today's date. Both depend on the clock (and the
 * name on the API), so each is its own browser-only piece with a skeleton;
 * the buttons don't, and work from the first paint.
 */
export function DashboardHeader() {
  const openCommand = useUiStore((state) => state.openCommand);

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
      actions={
        <>
          <QueryBoundary fallback={<ExportButton />} errorFallback={() => <ExportButton />}>
            <ExportReport />
          </QueryBoundary>
          {/* The palette, opened at its Create actions. */}
          <Button variant="primary" onClick={() => openCommand("New")}>
            <Plus />
            New
          </Button>
        </>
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

function ExportButton({ onClick }: { onClick?: () => void }) {
  return (
    <Button onClick={onClick} disabled={!onClick}>
      <Download />
      Export report
    </Button>
  );
}

interface ReportRow {
  section: string;
  item: string;
  value: number;
}

/**
 * The dashboard as a spreadsheet: its figures, and twelve months of cash
 * flow. Raw values, like every export: naira and counts, so it sums.
 */
function ExportReport() {
  const [{ data: summary }, { data: months }] = useSuspenseQueries({
    queries: [dashboardQueries.summary(), reportQueries.cashFlow(12)],
  });

  const download = () => {
    const rows: ReportRow[] = [
      { section: "Sites", item: "Active", value: summary.sites.active },
      { section: "Sites", item: "Behind schedule", value: summary.sites.behindSchedule },
      { section: "Contracts", item: "In progress (NGN)", value: summary.contracts.inProgress },
      { section: "Contracts", item: "Billed (NGN)", value: summary.contracts.billed },
      { section: "Receivables", item: "Outstanding (NGN)", value: summary.receivables.outstanding },
      { section: "Receivables", item: "Overdue (NGN)", value: summary.receivables.overdue },
      {
        section: "Receivables",
        item: "Overdue invoices",
        value: summary.receivables.overdueInvoices,
      },
      { section: "Crew", item: "On site today", value: summary.crew.onSite },
      { section: "Crew", item: "Rostered", value: summary.crew.rostered },
      ...Object.entries(summary.approvals).map(([kind, count]) => ({
        section: "Waiting for approval",
        item: kind.replace("_", " "),
        value: count,
      })),
      ...Object.entries(summary.sales.units).map(([status, count]) => ({
        section: "Units",
        item: status,
        value: count,
      })),
      ...months.flatMap((month) => [
        { section: `Cash flow ${month.month}`, item: "Invoiced (NGN)", value: month.invoiced },
        { section: `Cash flow ${month.month}`, item: "Collected (NGN)", value: month.collected },
      ]),
    ];
    downloadCsv(`dashboard-${toISODate(new Date())}.csv`, rows, [
      { header: "Section", value: (row) => row.section },
      { header: "Item", value: (row) => row.item },
      { header: "Value", value: (row) => row.value },
    ]);
    toast.success("Dashboard exported", { description: `${rows.length} figures` });
  };

  return <ExportButton onClick={download} />;
}
