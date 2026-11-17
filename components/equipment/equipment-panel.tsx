"use client";

import { ChartColumn, Table2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ColumnChart } from "@/components/charts/column-chart";
import {
  LogRepair,
  LogUsage,
  MoveEquipment,
  ScheduleService,
} from "@/components/equipment/equipment-forms";
import {
  EquipmentStatusBadge,
  formatDayRate,
  formatMeter,
  formatOwnership,
  asSentence,
  isOffHire,
  MAINTENANCE_KIND,
  METER_UNIT,
} from "@/components/equipment/equipment-status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EquipmentDetail, EquipmentUsageDay } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import {
  formatDate,
  formatDateParts,
  formatMoney,
  formatNumber,
  formatRelativeDay,
} from "@/lib/format";
import { useEquipment } from "@/lib/queries/equipment";

/** The selected machine in full: the register's side panel, and its drawer on a phone. */
export function EquipmentPanel({ id, showTitle = true }: { id: string; showTitle?: boolean }) {
  const { data: item } = useEquipment(id);
  return <PanelContent item={item} showTitle={showTitle} />;
}

export function EquipmentPanelSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 p-4.5">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-4 w-full" />
      <div className="mt-2 grid grid-cols-2 gap-4">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-9" />
        ))}
      </div>
      <Skeleton className="mt-2 h-32 w-full rounded-lg" />
    </div>
  );
}

/** "5 h", "7.5 h". */
const formatHours = (hours: number) =>
  `${formatNumber(hours, { decimals: Number.isInteger(hours) ? 0 : 1 })} h`;

function PanelContent({ item, showTitle }: { item: EquipmentDetail; showTitle: boolean }) {
  const now = new Date();
  const offHire = isOffHire(item.status);
  const next = item.nextService;

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2.5 border-b border-line px-4.5 py-4">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-sm text-ink-3">{item.code}</span>
          <EquipmentStatusBadge status={item.status} />
        </div>
        {showTitle && <h2 className="text-xl font-semibold">{item.name}</h2>}
        {item.note && <p className="text-md text-ink-2">{item.note}</p>}

        {item.repair && (
          <Alert tone={item.status === "out_of_service" ? "danger" : "warning"}>
            {asSentence(item.repair.reason)}{" "}
            {item.repair.backOn
              ? `Expected back ${formatDate(item.repair.backOn)}.`
              : "No date for its return yet."}
          </Alert>
        )}
        {!offHire && item.serviceDue && next && (
          <Alert tone="warning">
            {next.description} due {formatRelativeDay(next.dueOn, now)}
            {next.dueAtReading !== null &&
              item.meter &&
              `, or at ${formatMeter({ ...item.meter, reading: next.dueAtReading })}: ${formatHours(
                Math.max(0, next.dueAtReading - item.meter.reading),
              )} of work left`}
            .
          </Alert>
        )}

        <div className="mt-1 flex flex-wrap gap-2">
          <LogRepair item={item} />
          <ScheduleService item={item} />
          {!offHire && <MoveEquipment item={item} />}
          {!offHire && item.meter && <LogUsage item={item} />}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 border-b border-line px-4.5 py-4 text-md">
        <Fact label="Location">
          {item.location.kind === "project" ? (
            <Link href={`/projects/${item.location.id}`} className="hover:underline">
              {item.location.name}
            </Link>
          ) : (
            item.location.name
          )}
        </Fact>
        <Fact label="Operator">
          {item.operator ?? <span className="text-ink-3">Unassigned</span>}
        </Fact>
        <Fact label="Ownership">{formatOwnership(item)}</Fact>
        <Fact label="Cost">
          <span className="tabular-nums">{formatDayRate(item)}</span>
        </Fact>
        <Fact label={item.meter ? METER_UNIT[item.meter.unit].label : "Meter"}>
          <span className="tabular-nums">{formatMeter(item.meter)}</span>
        </Fact>
        <Fact label="Next service">
          {next ? (
            <>
              {formatDate(next.dueOn)} · {next.description}
              {next.dueAtReading !== null && item.meter && (
                <> at {formatMeter({ ...item.meter, reading: next.dueAtReading })}</>
              )}
            </>
          ) : (
            <span className="text-ink-3">None booked</span>
          )}
        </Fact>
      </dl>

      {item.meter && <UsageChart item={item} />}

      <section aria-labelledby={`${item.id}-log`}>
        <h3 id={`${item.id}-log`} className="px-4.5 pt-3.5 pb-1 text-md font-semibold">
          Maintenance log
        </h3>
        {item.maintenance.length === 0 ? (
          <p className="px-4.5 pt-1 pb-4 text-md text-ink-3">Nothing logged yet.</p>
        ) : (
          <ul className="pb-2">
            {item.maintenance.map((entry) => (
              <li key={entry.id} className="flex gap-3 px-4.5 py-2.5">
                <span className="w-14 shrink-0 pt-px text-sm text-ink-3 tabular-nums">
                  {formatDate(entry.date, "short")}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{entry.description}</span>
                  <span className="text-sm text-ink-3">
                    <span className={cn(entry.kind === "breakdown" && "font-medium text-danger")}>
                      {MAINTENANCE_KIND[entry.kind].short}
                    </span>
                    {[
                      entry.by &&
                        (entry.kind === "breakdown" ? `reported by ${entry.by}` : entry.by),
                      entry.cost !== null && formatMoney(entry.cost),
                    ]
                      .filter(Boolean)
                      .map((part) => ` · ${part}`)
                      .join("")}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-3">{label}</dt>
      <dd className="mt-0.5 wrap-break-word">{children}</dd>
    </div>
  );
}

const HOURS = [{ key: "hours", label: "Hours", appearance: "solid" as const }];

/**
 * Hours on the machine over the last 14 days, one column a day, today last.
 * The readout carries the highlighted day's hours and diesel; the table view
 * carries every day.
 */
function UsageChart({ item }: { item: EquipmentDetail }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const [selected, setSelected] = useState<string>();
  const days = item.usage;
  const today = days.at(-1);
  const current = days.find((day) => day.date === selected) ?? today;
  const totalHours = days.reduce((sum, day) => sum + day.hours, 0);
  const totalLitres = days.reduce((sum, day) => sum + day.litres, 0);
  const label = (day: EquipmentUsageDay) => {
    if (day.date === today?.date) return "Today";
    const parts = formatDateParts(day.date);
    return `${parts.weekday} ${parts.day} ${parts.month}`;
  };

  // An empty plot says nothing a sentence can't.
  if (totalHours === 0 && totalLitres === 0) {
    return (
      <section aria-labelledby={`${item.id}-usage`} className="border-b border-line px-4.5 py-4">
        <h3 id={`${item.id}-usage`} className="text-sm text-ink-3">
          Hours logged, last 14 days
        </h3>
        <p className="mt-1 text-md text-ink-3">Nothing logged in the last 14 days.</p>
      </section>
    );
  }

  return (
    <section aria-labelledby={`${item.id}-usage`} className="border-b border-line px-4.5 py-4">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${item.id}-usage`} className="text-sm text-ink-3">
          Hours logged, last 14 days
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-md font-medium">
            {formatHours(totalHours)}
            {totalLitres > 0 && (
              <span className="font-normal text-ink-3"> · {formatNumber(totalLitres)} L</span>
            )}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={view === "chart" ? "Show as a table" : "Show as a chart"}
            onClick={() => setView(view === "chart" ? "table" : "chart")}
          >
            {view === "chart" ? <Table2 /> : <ChartColumn />}
          </Button>
        </div>
      </div>

      {view === "table" ? (
        <Table className="mt-2">
          <TableHeader>
            <TableRow>
              <TableHead>Day</TableHead>
              <TableHead numeric>Hours</TableHead>
              <TableHead numeric>Diesel</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...days].reverse().map((day) => (
              <TableRow key={day.date}>
                <TableCell>{label(day)}</TableCell>
                <TableCell numeric>{day.hours ? formatHours(day.hours) : "—"}</TableCell>
                <TableCell numeric>{day.litres ? `${formatNumber(day.litres)} L` : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <>
          {current && (
            <p aria-live="polite" className="mt-1.5 text-sm text-ink-2 tabular-nums">
              <strong className="font-semibold text-ink">{label(current)}</strong> ·{" "}
              {current.hours ? formatHours(current.hours) : "Nothing logged"}
              {current.litres > 0 && ` · ${formatNumber(current.litres)} litres of diesel`}
            </p>
          )}
          <ColumnChart
            className="mt-1"
            plotHeight={96}
            aria-label="Hours logged by day"
            series={HOURS}
            data={days.map((day) => ({
              key: day.date,
              label: formatDateParts(day.date).day,
              description: label(day),
              values: { hours: day.hours },
            }))}
            selected={current?.date ?? ""}
            onSelectedChange={setSelected}
            formatValue={formatHours}
            formatTick={(hours) =>
              formatNumber(hours, { decimals: Number.isInteger(hours) ? 0 : 1 })
            }
          />
        </>
      )}
    </section>
  );
}
