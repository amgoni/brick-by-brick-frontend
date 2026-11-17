"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  planRows,
  STATUS_ORDER,
  UNIT_STATUS,
  unitPrice,
} from "@/components/properties/property-status";
import { UnitPanel } from "@/components/properties/unit-panel";
import { SaleSheet, type SalePrefill } from "@/components/properties/unit-forms";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip, ChipGroup } from "@/components/ui/chip";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useUrlParam } from "@/hooks/use-url-param";
import type { Development, PropertyUnit, UnitStatus } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import { formatCount, formatMoney, formatMoneyCompact, toISODate } from "@/lib/format";
import { propertyQueries, useDevelopments, useUnits } from "@/lib/queries/properties";

/*
 * The developments are data, not pages, so the one showing and the unit
 * picked are in the URL (?development=dev_lpr&unit=unt_lpr_b07) rather than
 * in routes: a link from a client's page opens straight onto their unit.
 */

/** The development in the URL, read when a button's pressed (no hook: the header isn't suspended). */
const developmentInUrl = () =>
  new URLSearchParams(window.location.search).get("development") ?? undefined;

export function PropertiesScreen() {
  const queryClient = useQueryClient();
  const [sale, setSale] = useState<{ open: boolean; prefill: SalePrefill }>({
    open: false,
    prefill: {},
  });
  const [exporting, setExporting] = useState(false);
  useLayoutEffect(() => () => setSale((current) => ({ ...current, open: false })), []);

  const priceList = async () => {
    setExporting(true);
    try {
      const developments = await queryClient.fetchQuery(propertyQueries.developments());
      const development =
        developments.find((entry) => entry.id === developmentInUrl()) ?? developments[0];
      if (!development) return;
      const units = await queryClient.fetchQuery(propertyQueries.units(development.id));
      const columns: CsvColumn<PropertyUnit>[] = [
        { header: "Unit", value: (unit) => unit.code },
        { header: "Type", value: (unit) => unit.type },
        { header: "Size", value: (unit) => unit.size },
        { header: "Location", value: (unit) => unit.location },
        { header: "Status", value: (unit) => unit.status },
        { header: "List price (NGN)", value: (unit) => unit.listPrice },
        { header: "Sold for (NGN)", value: (unit) => unit.sale?.price },
      ];
      downloadCsv(`price-list-${development.code}-${toISODate(new Date())}.csv`, units, columns);
      toast.success(`${development.name} price list exported`, {
        description: `${formatCount(units.length, "unit")}, ${formatCount(development.units.available, "available")}.`,
      });
    } catch {
      toast.error("The price list wasn't exported", { description: "Try again in a moment." });
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Properties"
        description="Units across your developments: availability, buyers and payment plans in one stacking plan."
        actions={
          <>
            <Button loading={exporting} onClick={priceList}>
              {!exporting && <Download />}
              Price list
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                setSale({ open: true, prefill: { developmentId: developmentInUrl() } })
              }
            >
              <FileText />
              Record sale
            </Button>
          </>
        }
      />
      <QueryBoundary fallback={<PlansSkeleton />}>
        <Plans
          onSell={(unit) =>
            setSale({
              open: true,
              prefill: { developmentId: unit.developmentId, unitId: unit.id },
            })
          }
        />
      </QueryBoundary>
      <SaleSheet
        open={sale.open}
        onOpenChange={(open) => setSale((current) => ({ ...current, open }))}
        prefill={sale.prefill}
      />
    </>
  );
}

function PlansSkeleton() {
  return (
    <>
      <Skeleton className="h-10.5 w-full max-w-160" />
      <div className="flex flex-wrap items-start gap-4">
        <Skeleton className="h-120 flex-[3_1_36rem] rounded-xl" />
        <Skeleton className="h-96 flex-[2_1_21rem] rounded-xl max-md:hidden" />
      </div>
    </>
  );
}

function Plans({ onSell }: { onSell: (unit: PropertyUnit) => void }) {
  const { data: developments } = useDevelopments();
  const [developmentId] = useUrlParam("development");
  const current = developments.find((entry) => entry.id === developmentId) ?? developments[0];

  // One history entry for both: a new development starts with no unit picked.
  const choose = (id: string) => {
    const params = new URLSearchParams(window.location.search);
    params.set("development", id);
    params.delete("unit");
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  };

  if (!current) return null;
  return (
    <Tabs value={current.id} onValueChange={choose}>
      <TabsList aria-label="Developments">
        {developments.map((development) => (
          <TabsTrigger
            key={development.id}
            value={development.id}
            count={Object.values(development.units).reduce((sum, count) => sum + count, 0)}
          >
            {development.name}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value={current.id}>
        <QueryBoundary key={current.id} fallback={<PlansSkeleton />}>
          <Plan development={current} onSell={onSell} />
        </QueryBoundary>
      </TabsContent>
    </Tabs>
  );
}

type Highlight = "all" | UnitStatus;

function Plan({
  development,
  onSell,
}: {
  development: Development;
  onSell: (unit: PropertyUnit) => void;
}) {
  const { data: units } = useUnits(development.id);
  const [unitId, select] = useUrlParam("unit");
  const [highlight, setHighlight] = useState<Highlight>("all");
  const desktop = useIsDesktop();
  const selected = units.find((unit) => unit.id === unitId) ?? (desktop ? units[0] : undefined);
  // On a phone, keep showing the last unit while its drawer slides shut.
  const [sheetUnit, setSheetUnit] = useState(selected);
  if (selected && selected.id !== sheetUnit?.id) setSheetUnit(selected);

  const counts = Object.fromEntries(
    STATUS_ORDER.map((status) => [status, units.filter((unit) => unit.status === status).length]),
  ) as Record<UnitStatus, number>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Card className="min-w-0 flex-[3_1_36rem]">
          <CardHeader>
            <CardTitle>{development.name}</CardTitle>
            <CardDescription>{development.description}</CardDescription>
            <CardAction className="text-right">
              <div className="text-sm text-ink-3">Sold value</div>
              <div className="font-semibold" title={formatMoney(development.soldValue)}>
                {formatMoneyCompact(development.soldValue)}
              </div>
            </CardAction>
          </CardHeader>
          <div className="flex flex-col gap-4 px-4.5 pt-1 pb-5">
            <ChipGroup
              value={highlight}
              onValueChange={(value) => setHighlight(value as Highlight)}
              aria-label="Highlight units by status"
              className="max-md:scrollbar-none max-md:flex-nowrap max-md:overflow-x-auto"
            >
              <Chip value="all" count={units.length}>
                All units
              </Chip>
              {STATUS_ORDER.filter((status) => counts[status] > 0).map((status) => (
                <Chip key={status} value={status} count={counts[status]}>
                  <span
                    aria-hidden="true"
                    className={cn("size-3 shrink-0 rounded-[3px]", UNIT_STATUS[status].swatch)}
                  />
                  {UNIT_STATUS[status].label}
                </Chip>
              ))}
            </ChipGroup>
            <StackingPlan
              units={units}
              selectedId={selected?.id}
              highlight={highlight}
              onSelect={select}
            />
          </div>
        </Card>

        {desktop && selected && (
          <Card
            className="min-w-0 flex-[2_1_21rem]"
            aria-label={`${development.code} ${selected.code}`}
          >
            <UnitPanel
              key={selected.id}
              development={development}
              unit={selected}
              onSell={onSell}
            />
          </Card>
        )}
      </div>

      {!desktop && (
        <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
          <SheetContent aria-describedby={undefined}>
            {sheetUnit && (
              <>
                <SheetHeader>
                  <SheetTitle>
                    {sheetUnit.code} · {sheetUnit.type}
                  </SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto">
                  <UnitPanel
                    key={sheetUnit.id}
                    development={development}
                    unit={units.find((unit) => unit.id === sheetUnit.id) ?? sheetUnit}
                    onSell={onSell}
                    showTitle={false}
                  />
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

/**
 * Floors (or rows) top first, one tile a unit. A tile's status is in its
 * words as well as its fill and border, so it never rests on colour alone;
 * highlighting a status dims the rest.
 */
function StackingPlan({
  units,
  selectedId,
  highlight,
  onSelect,
}: {
  units: PropertyUnit[];
  selectedId: string | undefined;
  highlight: Highlight;
  onSelect: (id: string) => void;
}) {
  const rows = planRows(units);
  const widest = Math.max(...rows.map((row) => row.units.length));
  return (
    <div className="overflow-x-auto pb-1">
      <div
        role="group"
        aria-label="Stacking plan"
        // The row labels' column is narrower on a phone, where every rem counts.
        className="flex min-w-[calc(4.5rem+var(--widest)*5.75rem)] flex-col gap-1.5 [--label:4.5rem] md:min-w-[calc(6.5rem+var(--widest)*5.75rem)] md:[--label:6.5rem]"
        style={{ "--widest": widest } as React.CSSProperties}
      >
        {rows.map((row) => (
          <div
            key={row.level}
            role="group"
            aria-label={row.level}
            className="grid grid-cols-[var(--label)_repeat(var(--units),minmax(5.25rem,1fr))] items-stretch gap-1.5"
            style={{ "--units": row.units.length } as React.CSSProperties}
          >
            <span aria-hidden="true" className="self-center text-sm text-ink-3">
              {row.level}
            </span>
            {row.units.map((unit) => {
              const isSelected = unit.id === selectedId;
              const dimmed = highlight !== "all" && unit.status !== highlight;
              return (
                <button
                  key={unit.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${unit.code}, ${unit.type}, ${UNIT_STATUS[unit.status].label}, ${formatMoneyCompact(unitPrice(unit))}`}
                  onClick={() => onSelect(unit.id)}
                  className={cn(
                    "flex min-h-13 flex-col items-start justify-center gap-0.5 rounded-md px-2.5 py-1.5 text-left transition-[opacity,background-color] hover:bg-hover",
                    UNIT_STATUS[unit.status].tile,
                    dimmed && "opacity-30",
                    isSelected && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
                  )}
                >
                  <span className="font-mono text-xs font-medium">{unit.code}</span>
                  <span className="text-2xs text-ink-2">{UNIT_STATUS[unit.status].label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
