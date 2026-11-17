import { SHADES, type StackedBarSegment } from "@/components/charts/stacked-bar";
import { cn } from "@/lib/cn";

export interface BarListSegment {
  key: string;
  value: number;
  shade: StackedBarSegment["shade"];
}

export interface BarListRow {
  key: string;
  label: React.ReactNode;
  /** Laid end to end from zero; one segment for a plain bar. */
  segments: BarListSegment[];
  /** A tick across the bar, on the same scale: a target, or work done. */
  marker?: number;
  /** The row's figures in words, beside the bar: "58% spent · 62% done". */
  value: string;
}

interface BarListProps {
  rows: BarListRow[];
  /** The scale's end. Defaults to the longest row. */
  max?: number;
  "aria-label": string;
  className?: string;
}

/**
 * Horizontal bars, one row a thing, drawn to the dataviz spec: the one data
 * colour and its validated tints (shared with StackedBar), 4px rounded ends,
 * a 2px gap between segments, and a hairline baseline. Every figure is
 * written beside its bar, so the bars are a picture of numbers that are
 * already on screen: nothing is only in a shade or on hover. A marker is a
 * tick in ink, told apart from the bar by shape, not colour.
 */
export function BarList({ rows, max, "aria-label": ariaLabel, className }: BarListProps) {
  const scale =
    max ??
    Math.max(
      1,
      ...rows.map((row) =>
        Math.max(
          row.segments.reduce((sum, segment) => sum + segment.value, 0),
          row.marker ?? 0,
        ),
      ),
    );
  const percent = (value: number) => `${Math.min(100, (value / scale) * 100)}%`;

  return (
    <ul
      data-slot="bar-list"
      aria-label={ariaLabel}
      // Three columns shared by every row (subgrid), so all the tracks are the same length.
      className={cn(
        "grid grid-cols-[minmax(0,12rem)_minmax(6rem,1fr)_auto] gap-x-4 gap-y-3",
        className,
      )}
    >
      {rows.map((row) => (
        <li key={row.key} className="col-span-3 grid grid-cols-subgrid items-center gap-y-1">
          <span className="truncate text-md font-medium max-sm:col-span-3">{row.label}</span>
          <div
            aria-hidden="true"
            className="relative flex h-3.5 min-w-0 gap-0.5 border-l border-line-strong max-sm:col-span-2"
          >
            {row.segments
              .filter((segment) => segment.value > 0)
              .map((segment) => (
                <span
                  key={segment.key}
                  className={cn("h-full min-w-0.5 rounded-r-[4px]", SHADES[segment.shade])}
                  style={{ width: percent(segment.value) }}
                />
              ))}
            {row.marker !== undefined && (
              <span
                className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-ink"
                style={{ left: `calc(${percent(row.marker)} - 1px)` }}
              />
            )}
          </div>
          <span className="text-sm text-ink-2 tabular-nums">{row.value}</span>
        </li>
      ))}
    </ul>
  );
}

export type LegendItem =
  { label: string; shade: StackedBarSegment["shade"] } | { label: string; marker: true };

/** The key to a BarList with more than one series, or a marker: drawn the way the bars are. */
export function BarListLegend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          {"marker" in item ? (
            <span aria-hidden="true" className="h-3.5 w-0.5 rounded-full bg-ink" />
          ) : (
            <span aria-hidden="true" className={cn("size-2.5 rounded-[3px]", SHADES[item.shade])} />
          )}
          {item.label}
        </li>
      ))}
    </ul>
  );
}
