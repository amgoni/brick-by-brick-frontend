"use client";

import { BellRing, Download, Lightbulb, Printer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BarList, BarListLegend } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import { QueryBoundary } from "@/components/data/query-boundary";
import { reportByKey } from "@/components/reports/report-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import type { AgingBucket, ReportKey } from "@/lib/api/types";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import {
  formatCount,
  formatDateParts,
  formatDateTime,
  formatMoney,
  formatMoneyCompact,
  formatNumber,
  formatPercent,
  toISODate,
} from "@/lib/format";
import { useReport, useReportCatalogue, useScheduleReport } from "@/lib/queries/reports";

/*
 * Each report is a card: what it covers and when it was worked out, the
 * chart, a sentence on what stands out, and a table with every figure.
 * Exports are CSV from raw values; Print is the browser's (Save as PDF).
 */

export function ReportView({ reportKey }: { reportKey: ReportKey }) {
  return (
    <QueryBoundary fallback={<ReportSkeleton reportKey={reportKey} />}>
      {reportKey === "budget-vs-actual" && <BudgetVsActual />}
      {reportKey === "receivables-aging" && <ReceivablesAging />}
      {reportKey === "stock-valuation" && <StockValuation />}
      {reportKey === "labour-cost" && <LabourCost />}
      {reportKey === "sales" && <Sales />}
    </QueryBoundary>
  );
}

function ReportSkeleton({ reportKey }: { reportKey: ReportKey }) {
  return (
    <Card className="min-w-0 flex-[4_1_40rem]">
      <CardHeader>
        <CardTitle>{reportByKey(reportKey).name}</CardTitle>
        <Skeleton className="h-4 w-56" />
      </CardHeader>
      <div className="flex flex-col gap-3 p-4.5">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-5 w-full" />
        ))}
      </div>
      <TableSkeleton rows={5} columns={5} />
    </Card>
  );
}

interface ReportCardProps<T> {
  reportKey: ReportKey;
  scope: string;
  asOf: string;
  /** The rows and columns of its CSV: raw values, naira and ISO dates. */
  csv: { rows: T[]; columns: CsvColumn<T>[] };
  children: React.ReactNode;
}

function ReportCard<T>({ reportKey, scope, asOf, csv, children }: ReportCardProps<T>) {
  const report = reportByKey(reportKey);
  const exportCsv = () => {
    downloadCsv(`${reportKey}-${toISODate(new Date())}.csv`, csv.rows, csv.columns);
    toast.success(`${report.name} exported`, {
      description: `${formatCount(csv.rows.length, "row")}, amounts in naira.`,
    });
  };
  return (
    <Card className="min-w-0 flex-[4_1_40rem] print:border-0">
      <CardHeader>
        <CardTitle className="text-lg">{report.name}</CardTitle>
        <CardDescription>
          {scope} · as of {formatDateTime(asOf)}
        </CardDescription>
        <CardAction className="flex flex-wrap gap-2 print:hidden">
          <Schedule reportKey={reportKey} />
          <Button size="sm" onClick={exportCsv}>
            <Download />
            CSV
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer />
            Print
          </Button>
        </CardAction>
      </CardHeader>
      {children}
    </Card>
  );
}

/** Emailed on Monday mornings, or not: a switch that flips at once. */
function Schedule({ reportKey }: { reportKey: ReportKey }) {
  const { data: catalogue } = useReportCatalogue();
  const schedule = useScheduleReport();
  const on = Boolean(catalogue.find((entry) => entry.key === reportKey)?.schedule);
  return (
    <Button
      size="sm"
      aria-pressed={on}
      onClick={() =>
        schedule.mutate(
          { report: reportKey, enabled: !on },
          {
            onSuccess: (report) =>
              toast.success(
                report.schedule
                  ? `${report.name} will be emailed to you`
                  : `${report.name} won't be emailed`,
                { description: report.schedule ? "Every Monday at 7:00 AM." : undefined },
              ),
            onError: () =>
              toast.error("The schedule wasn't changed", { description: "Try again." }),
          },
        )
      }
      className="aria-pressed:border-accent aria-pressed:text-accent"
    >
      <BellRing />
      {on ? "Emailed Mondays 7:00" : "Schedule email"}
    </Button>
  );
}

function Takeaway({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2.5 rounded-lg border border-line bg-surface-muted px-3.5 py-3 text-md">
      <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-3" />
      <span>{children}</span>
    </p>
  );
}

const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

// ---------------------------------------------------------------------------
// Budget vs actual
// ---------------------------------------------------------------------------

function BudgetVsActual() {
  const { data } = useReport("budget-vs-actual");
  const rows = data.rows.map((row) => {
    const spent = share(row.spent, row.budget);
    // Points of budget spent beyond the share of the work done: positive is spending ahead.
    const ahead = Math.round(spent * 100) - Math.round(row.progress * 100);
    return { ...row, spentShare: spent, ahead };
  });
  const worst = [...rows].sort((a, b) => b.ahead - a.ahead)[0];
  const totals = {
    budget: rows.reduce((sum, row) => sum + row.budget, 0),
    spent: rows.reduce((sum, row) => sum + row.spent, 0),
  };

  return (
    <ReportCard
      reportKey="budget-vs-actual"
      scope={formatCount(rows.length, "active project")}
      asOf={data.asOf}
      csv={{
        rows,
        columns: [
          { header: "Project", value: (row) => row.project.name },
          { header: "Budget (NGN)", value: (row) => row.budget },
          { header: "Spent (NGN)", value: (row) => row.spent },
          { header: "Left (NGN)", value: (row) => row.budget - row.spent },
          { header: "Spent %", value: (row) => Math.round(row.spentShare * 100) },
          { header: "Done %", value: (row) => Math.round(row.progress * 100) },
        ],
      }}
    >
      <div className="flex flex-col gap-4 px-4.5 pt-1 pb-4.5">
        <BarListLegend
          items={[
            { label: "Spent, % of budget", shade: "full" },
            { label: "Work done", marker: true },
          ]}
        />
        <BarList
          aria-label="Budget spent and work done, by project"
          max={1}
          rows={rows.map((row) => ({
            key: row.project.id,
            label: row.project.name,
            segments: [{ key: "spent", value: row.spentShare, shade: "full" }],
            marker: row.progress,
            value: `${formatPercent(row.spentShare)} spent · ${formatPercent(row.progress)} done`,
          }))}
        />
        {worst && (
          <Takeaway>
            {worst.ahead > 0
              ? `${worst.project.name} has spent ${worst.ahead} points more of its budget than the work it has done.`
              : "Every active project's spend is within the work it has done."}
          </Takeaway>
        )}
      </div>
      <Table className="min-w-170">
        <TableHeader>
          <TableRow>
            <TableHead>Project</TableHead>
            <TableHead numeric>Budget</TableHead>
            <TableHead numeric>Spent</TableHead>
            <TableHead numeric>Left</TableHead>
            <TableHead numeric>Done</TableHead>
            <TableHead>Variance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.project.id}>
              <TableCell className="font-medium">
                <Link href={`/projects/${row.project.id}/budget`} className="hover:underline">
                  {row.project.name}
                </Link>
              </TableCell>
              <TableCell numeric title={formatMoney(row.budget)}>
                {formatMoneyCompact(row.budget)}
              </TableCell>
              <TableCell numeric title={formatMoney(row.spent)}>
                {formatMoneyCompact(row.spent)}
              </TableCell>
              <TableCell numeric>{formatMoneyCompact(row.budget - row.spent)}</TableCell>
              <TableCell numeric>{formatPercent(row.progress)}</TableCell>
              <TableCell>
                <Badge tone={row.ahead >= 5 ? "danger" : row.ahead > 0 ? "warning" : "success"}>
                  {row.ahead > 0
                    ? `Spend ahead by ${row.ahead} pts`
                    : `Within by ${-row.ahead} pts`}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>All active projects</TableCell>
            <TableCell numeric>{formatMoneyCompact(totals.budget)}</TableCell>
            <TableCell numeric>{formatMoneyCompact(totals.spent)}</TableCell>
            <TableCell numeric>{formatMoneyCompact(totals.budget - totals.spent)}</TableCell>
            <TableCell numeric />
            <TableCell>{formatPercent(share(totals.spent, totals.budget))} spent</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </ReportCard>
  );
}

// ---------------------------------------------------------------------------
// Receivables aging
// ---------------------------------------------------------------------------

const BUCKETS: { key: AgingBucket; label: string; long: string }[] = [
  { key: "current", label: "Current", long: "Not yet due" },
  { key: "1-30", label: "1–30", long: "1 to 30 days overdue" },
  { key: "31-60", label: "31–60", long: "31 to 60 days overdue" },
  { key: "61-90", label: "61–90", long: "61 to 90 days overdue" },
  { key: "90+", label: "90+", long: "Over 90 days overdue" },
];

const MILLION = 1_000_000;

function ReceivablesAging() {
  const { data } = useReport("receivables-aging");
  const [selected, setSelected] = useState<string>("1-30");
  const sumOf = (bucket: AgingBucket) =>
    data.rows.reduce((sum, row) => sum + row.amounts[bucket], 0);
  const totals = BUCKETS.map((bucket) => ({ ...bucket, amount: sumOf(bucket.key) }));
  const rowTotal = (row: (typeof data.rows)[number]) =>
    Object.values(row.amounts).reduce((sum, amount) => sum + amount, 0);
  const all = totals.reduce((sum, bucket) => sum + bucket.amount, 0);
  const overdue = all - (totals[0]?.amount ?? 0);
  const over30 = totals.slice(2).reduce((sum, bucket) => sum + bucket.amount, 0);
  const lateClient = [...data.rows].sort(
    (a, b) => rowTotal(b) - b.amounts.current - (rowTotal(a) - a.amounts.current),
  )[0];
  const current = totals.find((bucket) => bucket.key === selected) ?? totals[0]!;
  const invoices = data.rows.reduce((sum, row) => sum + row.invoices, 0);

  return (
    <ReportCard
      reportKey="receivables-aging"
      scope={formatCount(invoices, "unpaid invoice")}
      asOf={data.asOf}
      csv={{
        rows: data.rows,
        columns: [
          { header: "Client", value: (row) => row.client.name },
          ...BUCKETS.map((bucket) => ({
            header: `${bucket.long} (NGN)`,
            value: (row: (typeof data.rows)[number]) => row.amounts[bucket.key],
          })),
          { header: "Total (NGN)", value: rowTotal },
        ],
      }}
    >
      <div className="flex flex-col gap-3 px-4.5 pt-1 pb-4.5">
        <p aria-live="polite" className="text-sm text-ink-2 tabular-nums">
          <strong className="font-semibold text-ink">{current.long}</strong> ·{" "}
          {formatMoney(current.amount)} ({formatPercent(share(current.amount, all))} of what&rsquo;s
          owed)
        </p>
        <ColumnChart
          aria-label="Receivables by age"
          plotHeight={150}
          series={[{ key: "owed", label: "Owed", appearance: "solid" }]}
          data={totals.map((bucket) => ({
            key: bucket.key,
            label: bucket.label,
            description: bucket.long,
            values: { owed: bucket.amount / MILLION },
          }))}
          selected={current.key}
          onSelectedChange={setSelected}
          formatValue={(millions) => formatMoneyCompact(millions * MILLION)}
          formatTick={(millions) => formatNumber(millions)}
        />
        <Takeaway>
          {overdue === 0
            ? "Nothing is overdue."
            : `${formatMoneyCompact(overdue)} is overdue, ${
                over30 === 0
                  ? "all of it within 30 days"
                  : `${formatMoneyCompact(over30)} of it by more than 30 days`
              }.${lateClient && rowTotal(lateClient) > lateClient.amounts.current ? ` ${lateClient.client.name} owes the most of it (${formatMoneyCompact(rowTotal(lateClient) - lateClient.amounts.current)}).` : ""}`}
        </Takeaway>
      </div>
      <Table className="min-w-170">
        <TableHeader>
          <TableRow>
            <TableHead>Client</TableHead>
            {BUCKETS.map((bucket) => (
              <TableHead key={bucket.key} numeric>
                <abbr title={bucket.long} className="no-underline">
                  {bucket.label}
                </abbr>
              </TableHead>
            ))}
            <TableHead numeric>Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.rows.map((row) => (
            <TableRow key={row.client.id}>
              <TableCell className="font-medium">
                <Link href={`/clients?client=${row.client.id}`} className="hover:underline">
                  {row.client.name}
                </Link>
              </TableCell>
              {BUCKETS.map((bucket) => (
                <TableCell
                  key={bucket.key}
                  numeric
                  className={row.amounts[bucket.key] ? "" : "text-ink-3"}
                >
                  {row.amounts[bucket.key] ? formatMoneyCompact(row.amounts[bucket.key]) : "—"}
                </TableCell>
              ))}
              <TableCell numeric className="font-medium" title={formatMoney(rowTotal(row))}>
                {formatMoneyCompact(rowTotal(row))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>All clients</TableCell>
            {totals.map((bucket) => (
              <TableCell key={bucket.key} numeric>
                {formatMoneyCompact(bucket.amount)}
              </TableCell>
            ))}
            <TableCell numeric>{formatMoneyCompact(all)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </ReportCard>
  );
}

// ---------------------------------------------------------------------------
// Stock valuation
// ---------------------------------------------------------------------------

function StockValuation() {
  const { data } = useReport("stock-valuation");
  const total = data.rows.reduce((sum, row) => sum + row.value, 0);
  const low = data.rows.reduce((sum, row) => sum + row.lowLines, 0);
  const top = data.rows[0];
  return (
    <ReportCard
      reportKey="stock-valuation"
      scope={`${formatCount(data.rows.length, "store")} · ${formatMoneyCompact(total)} held`}
      asOf={data.asOf}
      csv={{
        rows: data.rows,
        columns: [
          { header: "Location", value: (row) => row.location.name },
          { header: "Lines", value: (row) => row.lines },
          { header: "Value (NGN)", value: (row) => row.value },
          { header: "Share %", value: (row) => Math.round(share(row.value, total) * 100) },
          { header: "Lines below reorder level", value: (row) => row.lowLines },
        ],
      }}
    >
      <div className="flex flex-col gap-4 px-4.5 pt-1 pb-4.5">
        <BarList
          aria-label="Stock value by store"
          rows={data.rows.map((row) => ({
            key: row.location.id,
            label: row.location.name,
            segments: [{ key: "value", value: row.value, shade: "full" }],
            value: `${formatMoneyCompact(row.value)} · ${formatPercent(share(row.value, total))}`,
          }))}
        />
        {top && (
          <Takeaway>
            {top.location.name} holds {formatPercent(share(top.value, total))} of the stock&rsquo;s
            value.{" "}
            {low > 0
              ? `${formatCount(low, "line is", "lines are")} below the reorder level.`
              : "Nothing is below its reorder level."}
          </Takeaway>
        )}
      </div>
      <Table className="min-w-150">
        <TableHeader>
          <TableRow>
            <TableHead>Location</TableHead>
            <TableHead numeric>Lines</TableHead>
            <TableHead numeric>Value</TableHead>
            <TableHead numeric>Share</TableHead>
            <TableHead>Below reorder level</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.rows.map((row) => (
            <TableRow key={row.location.id}>
              <TableCell className="font-medium">
                <Link href="/inventory" className="hover:underline">
                  {row.location.name}
                </Link>
              </TableCell>
              <TableCell numeric>{formatNumber(row.lines)}</TableCell>
              <TableCell numeric>{formatMoney(row.value)}</TableCell>
              <TableCell numeric>{formatPercent(share(row.value, total))}</TableCell>
              <TableCell>
                {row.lowLines > 0 ? (
                  <Badge tone="warning">{formatCount(row.lowLines, "line")}</Badge>
                ) : (
                  <Badge tone="neutral">None</Badge>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>All stores</TableCell>
            <TableCell numeric>
              {formatNumber(data.rows.reduce((sum, row) => sum + row.lines, 0))}
            </TableCell>
            <TableCell numeric>{formatMoney(total)}</TableCell>
            <TableCell numeric>100%</TableCell>
            <TableCell>{formatCount(low, "line")}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </ReportCard>
  );
}

// ---------------------------------------------------------------------------
// Labour cost by site
// ---------------------------------------------------------------------------

/** "2–8 Nov" */
function weekLabel(weekOf: string) {
  const start = formatDateParts(weekOf);
  const end = formatDateParts(Date.parse(`${weekOf}T12:00:00Z`) + 6 * 86_400_000);
  return start.month === end.month
    ? `${start.day}–${end.day} ${end.month}`
    : `${start.day} ${start.month} – ${end.day} ${end.month}`;
}

function LabourCost() {
  const { data } = useReport("labour-cost");
  const rows = data.rows.map((row) => ({ ...row, total: row.regular + row.overtime }));
  const regular = rows.reduce((sum, row) => sum + row.regular, 0);
  const overtime = rows.reduce((sum, row) => sum + row.overtime, 0);
  const rostered = rows.reduce((sum, row) => sum + row.rostered, 0);
  const mostOvertime = [...rows].sort(
    (a, b) => share(b.overtime, b.total) - share(a.overtime, a.total),
  )[0];

  return (
    <ReportCard
      reportKey="labour-cost"
      scope={
        data.weekOf ? `Timesheets for the week of ${weekLabel(data.weekOf)}` : "No timesheets yet"
      }
      asOf={data.asOf}
      csv={{
        rows,
        columns: [
          { header: "Site", value: (row) => row.site.name },
          { header: "Week of", value: () => data.weekOf },
          { header: "Rostered", value: (row) => row.rostered },
          { header: "Regular (NGN)", value: (row) => row.regular },
          { header: "Overtime (NGN)", value: (row) => row.overtime },
          { header: "Total (NGN)", value: (row) => row.total },
        ],
      }}
    >
      <div className="flex flex-col gap-4 px-4.5 pt-1 pb-4.5">
        <BarListLegend
          items={[
            { label: "Regular hours", shade: "full" },
            { label: "Overtime", shade: "strong" },
          ]}
        />
        <BarList
          aria-label="Labour cost by site, regular and overtime"
          rows={rows.map((row) => ({
            key: row.site.id,
            label: row.site.name,
            segments: [
              { key: "regular", value: row.regular, shade: "full" },
              { key: "overtime", value: row.overtime, shade: "strong" },
            ],
            value: `${formatMoneyCompact(row.total)} · ${formatPercent(share(row.overtime, row.total))} overtime`,
          }))}
        />
        {mostOvertime && mostOvertime.overtime > 0 && (
          <Takeaway>
            Overtime is {formatPercent(share(mostOvertime.overtime, mostOvertime.total))} of labour
            at {mostOvertime.site.name}, the highest of any site.
          </Takeaway>
        )}
      </div>
      <Table className="min-w-170">
        <TableHeader>
          <TableRow>
            <TableHead>Site</TableHead>
            <TableHead numeric>Rostered</TableHead>
            <TableHead numeric>Regular</TableHead>
            <TableHead numeric>Overtime</TableHead>
            <TableHead numeric>Total</TableHead>
            <TableHead numeric>Per head</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.site.id}>
              <TableCell className="font-medium">
                <Link href="/staff/timesheets" className="hover:underline">
                  {row.site.name}
                </Link>
              </TableCell>
              <TableCell numeric>{formatNumber(row.rostered)}</TableCell>
              <TableCell numeric>{formatMoney(row.regular)}</TableCell>
              <TableCell numeric>{formatMoney(row.overtime)}</TableCell>
              <TableCell numeric className="font-medium">
                {formatMoney(row.total)}
              </TableCell>
              <TableCell numeric>
                {row.rostered ? formatMoneyCompact(row.total / row.rostered) : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>All sites</TableCell>
            <TableCell numeric>{formatNumber(rostered)}</TableCell>
            <TableCell numeric>{formatMoney(regular)}</TableCell>
            <TableCell numeric>{formatMoney(overtime)}</TableCell>
            <TableCell numeric>{formatMoney(regular + overtime)}</TableCell>
            <TableCell numeric>
              {rostered ? formatMoneyCompact((regular + overtime) / rostered) : "—"}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </ReportCard>
  );
}

// ---------------------------------------------------------------------------
// Sales by development
// ---------------------------------------------------------------------------

function Sales() {
  const { data } = useReport("sales");
  const rows = data.rows.map((row) => ({
    ...row,
    total: row.units.sold + row.units.reserved + row.units.leased + row.units.available,
  }));
  const units = rows.reduce((sum, row) => sum + row.total, 0);
  const sold = rows.reduce((sum, row) => sum + row.units.sold, 0);
  const value = rows.reduce((sum, row) => sum + row.soldValue, 0);

  return (
    <ReportCard
      reportKey="sales"
      scope={`${formatCount(rows.length, "development")} · ${formatCount(units, "unit")}`}
      asOf={data.asOf}
      csv={{
        rows,
        columns: [
          { header: "Development", value: (row) => row.development.name },
          { header: "Units", value: (row) => row.total },
          { header: "Sold", value: (row) => row.units.sold },
          { header: "Reserved", value: (row) => row.units.reserved },
          { header: "Leased", value: (row) => row.units.leased },
          { header: "Available", value: (row) => row.units.available },
          { header: "Sold value (NGN)", value: (row) => row.soldValue },
        ],
      }}
    >
      <div className="flex flex-col gap-4 px-4.5 pt-1 pb-4.5">
        <BarListLegend
          items={[
            { label: "Sold", shade: "full" },
            { label: "Reserved", shade: "strong" },
            { label: "Leased", shade: "soft" },
            { label: "Available", shade: "outline" },
          ]}
        />
        <BarList
          aria-label="Units by status, by development"
          rows={rows.map((row) => ({
            key: row.development.id,
            label: row.development.name,
            segments: [
              { key: "sold", value: row.units.sold, shade: "full" },
              { key: "reserved", value: row.units.reserved, shade: "strong" },
              { key: "leased", value: row.units.leased, shade: "soft" },
              { key: "available", value: row.units.available, shade: "outline" },
            ],
            value: `${formatPercent(share(row.units.sold, row.total))} sold · ${formatMoneyCompact(row.soldValue)}`,
          }))}
        />
        <Takeaway>
          {formatNumber(sold)} of {formatCount(units, "unit")} sold, worth{" "}
          {formatMoneyCompact(value)}.
        </Takeaway>
      </div>
      <Table className="min-w-170">
        <TableHeader>
          <TableRow>
            <TableHead>Development</TableHead>
            <TableHead numeric>Units</TableHead>
            <TableHead numeric>Sold</TableHead>
            <TableHead numeric>Reserved</TableHead>
            <TableHead numeric>Leased</TableHead>
            <TableHead numeric>Available</TableHead>
            <TableHead numeric>Sold value</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.development.id}>
              <TableCell className="font-medium">
                <Link
                  href={`/properties?development=${row.development.id}`}
                  className="hover:underline"
                >
                  {row.development.name}
                </Link>
              </TableCell>
              <TableCell numeric>{formatNumber(row.total)}</TableCell>
              <TableCell numeric>{formatNumber(row.units.sold)}</TableCell>
              <TableCell numeric>{formatNumber(row.units.reserved)}</TableCell>
              <TableCell numeric>{formatNumber(row.units.leased)}</TableCell>
              <TableCell numeric>{formatNumber(row.units.available)}</TableCell>
              <TableCell numeric title={formatMoney(row.soldValue)}>
                {formatMoneyCompact(row.soldValue)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>All developments</TableCell>
            <TableCell numeric>{formatNumber(units)}</TableCell>
            <TableCell numeric>{formatNumber(sold)}</TableCell>
            <TableCell numeric>
              {formatNumber(rows.reduce((sum, row) => sum + row.units.reserved, 0))}
            </TableCell>
            <TableCell numeric>
              {formatNumber(rows.reduce((sum, row) => sum + row.units.leased, 0))}
            </TableCell>
            <TableCell numeric>
              {formatNumber(rows.reduce((sum, row) => sum + row.units.available, 0))}
            </TableCell>
            <TableCell numeric>{formatMoneyCompact(value)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </ReportCard>
  );
}
