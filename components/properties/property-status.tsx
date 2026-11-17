import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { PropertyUnit, UnitStatus } from "@/lib/api/types";

/** Properties' vocabulary: a unit's status, as a badge and as a tile on the stacking plan. */

export const UNIT_STATUS: Record<
  UnitStatus,
  { label: string; tone: BadgeTone; tile: string; swatch: string }
> = {
  available: {
    label: "Available",
    tone: "success",
    tile: "border-[1.5px] border-line-strong",
    swatch: "border-[1.5px] border-line-strong",
  },
  reserved: {
    label: "Reserved",
    tone: "warning",
    tile: "border-[1.5px] border-dashed border-data",
    swatch: "border-[1.5px] border-dashed border-data",
  },
  sold: {
    label: "Sold",
    tone: "info",
    tile: "border-[1.5px] border-data/55 bg-data/15",
    swatch: "border-[1.5px] border-data/55 bg-data/15",
  },
  leased: {
    label: "Leased",
    tone: "neutral",
    tile: "border-[1.5px] border-dotted border-data bg-data/6",
    swatch: "border-[1.5px] border-dotted border-data bg-data/6",
  },
};

/** The order statuses are listed in: what's for sale first. */
export const STATUS_ORDER: UnitStatus[] = ["available", "reserved", "sold", "leased"];

export function UnitStatusBadge({ status }: { status: UnitStatus }) {
  return <Badge tone={UNIT_STATUS[status].tone}>{UNIT_STATUS[status].label}</Badge>;
}

/** What a unit goes for: its sale price once sold, its list price before. */
export const unitPrice = (unit: PropertyUnit) => unit.sale?.price ?? unit.listPrice;

/** The plan's rows, in the order the server sends the units (top floor first). */
export function planRows(units: PropertyUnit[]): { level: string; units: PropertyUnit[] }[] {
  const rows: { level: string; units: PropertyUnit[] }[] = [];
  for (const unit of units) {
    const row = rows.find((entry) => entry.level === unit.level);
    if (row) row.units.push(unit);
    else rows.push({ level: unit.level, units: [unit] });
  }
  return rows;
}
