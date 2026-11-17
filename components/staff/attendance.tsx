"use client";

import { Download } from "lucide-react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { AttendanceBadge, clockInMethod } from "@/components/staff/staff-status";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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
import type { AttendanceToday, ClockIn } from "@/lib/api/types";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import {
  formatCount,
  formatDate,
  formatNumber,
  formatPercent,
  formatTime,
  toLagosTime,
} from "@/lib/format";
import { useAttendanceToday } from "@/lib/queries/staff";

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/** Lagos "07:30" as the time format the app uses everywhere: "7:30 AM". */
const formatClock = (date: string, time: string) => formatTime(`${date}T${time}:00+01:00`);

/** The Attendance today tab: each site's headcount against its roster, and the clock-in log. */
export function Attendance() {
  return (
    <QueryBoundary fallback={<AttendanceSkeleton />}>
      <AttendanceBody />
    </QueryBoundary>
  );
}

function AttendanceSkeleton() {
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(12rem,100%),1fr))] gap-3">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <Card>
        <TableSkeleton rows={8} columns={5} />
      </Card>
    </>
  );
}

const EXPORT_COLUMNS: CsvColumn<ClockIn>[] = [
  { header: "Name", value: (entry) => entry.name },
  { header: "Headcount", value: (entry) => entry.headcount },
  { header: "Where", value: (entry) => entry.workplace.name },
  // Lagos time, as the site saw it: the instant in UTC would read an hour early.
  { header: "Clocked in", value: (entry) => (entry.at ? toLagosTime(entry.at) : null) },
  { header: "Method", value: (entry) => entry.method },
  { header: "Status", value: (entry) => entry.status },
  { header: "Minutes late", value: (entry) => entry.minutesLate },
  { header: "Leave until", value: (entry) => entry.leave?.until },
];

function AttendanceBody() {
  const { data } = useAttendanceToday();
  return (
    <>
      <ul
        aria-label="Clocked in by site"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(12rem,100%),1fr))] gap-3"
      >
        {data.sites.map((site) => (
          <li
            key={site.project.id}
            className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-4 py-3.5"
          >
            <span className="truncate text-sm text-ink-3">{site.project.name}</span>
            <span className="text-2xl font-semibold">
              {formatNumber(site.onSite)}{" "}
              <span className="text-md font-medium text-ink-3">
                / {formatNumber(site.rostered)}
              </span>
            </span>
            <Progress
              value={ratio(site.onSite, site.rostered) * 100}
              aria-label={`${site.project.name}, clocked in`}
            />
            <span className="text-sm text-ink-3">
              {formatPercent(ratio(site.onSite, site.rostered))} clocked in
            </span>
          </li>
        ))}
      </ul>
      <ClockInLog data={data} />
    </>
  );
}

function ClockInLog({ data }: { data: AttendanceToday }) {
  const exportDay = () => {
    downloadCsv(`clock-ins-${data.date}.csv`, data.log, EXPORT_COLUMNS);
    toast.success(`Exported ${formatCount(data.log.length, "line")}`, {
      description: `Clock-ins for ${formatDate(data.date, "long")}.`,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Clock-in log</CardTitle>
        <CardDescription>
          {formatDate(data.date, "full")} · sites start at {formatClock(data.date, data.siteStart)},
          geofenced to each site boundary
        </CardDescription>
        <CardAction>
          <Button size="sm" onClick={exportDay}>
            <Download />
            Export day
          </Button>
        </CardAction>
      </CardHeader>

      <ul className="md:hidden">
        {data.log.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-1 border-t border-line px-4.5 py-3">
            <span className="flex items-start justify-between gap-3">
              <span className="font-medium">{entry.name}</span>
              <AttendanceBadge entry={entry} />
            </span>
            <span className="text-sm text-ink-3">
              {entry.workplace.name}
              {entry.at && <span className="tabular-nums"> · {formatTime(entry.at)}</span>}
            </span>
            <span className="text-sm text-ink-3">{clockInMethod(entry)}</span>
          </li>
        ))}
      </ul>

      <Table className="min-w-180 max-md:hidden">
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Where</TableHead>
            <TableHead numeric>In</TableHead>
            <TableHead>Method</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.log.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className="font-medium">{entry.name}</TableCell>
              <TableCell className="text-ink-2">{entry.workplace.name}</TableCell>
              <TableCell numeric>{entry.at ? formatTime(entry.at) : "—"}</TableCell>
              <TableCell className="text-ink-2">{clockInMethod(entry)}</TableCell>
              <TableCell>
                <AttendanceBadge entry={entry} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
