"use client";

import { Forklift } from "lucide-react";
import { useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { EquipmentPanel, EquipmentPanelSkeleton } from "@/components/equipment/equipment-panel";
import {
  EQUIPMENT_STATUS,
  EquipmentStatusBadge,
  formatOwnership,
  nextServiceLabel,
} from "@/components/equipment/equipment-status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, ChipGroup } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useUrlParam } from "@/hooks/use-url-param";
import type { Equipment, EquipmentStatus } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { useEquipmentList } from "@/lib/queries/equipment";

/*
 * Tens of machines, so the register loads whole and filters in the browser.
 * The selected one is in the URL (?equipment=eqp_004), so the dashboard's
 * "service due", Ctrl K and links can open it.
 */

const FILTERS = ["all", ...(Object.keys(EQUIPMENT_STATUS) as EquipmentStatus[])] as const;
type Filter = (typeof FILTERS)[number];

export function EquipmentRegister() {
  return (
    <QueryBoundary fallback={<RegisterSkeleton />}>
      <Register />
    </QueryBoundary>
  );
}

function RegisterSkeleton() {
  return (
    <>
      <div className="flex gap-2">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-28 rounded-full md:h-8.5" />
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <Card className="flex-[3_1_38rem]">
          <TableSkeleton rows={10} columns={5} />
        </Card>
        <Card className="flex-[2_1_22rem] max-md:hidden">
          <EquipmentPanelSkeleton />
        </Card>
      </div>
    </>
  );
}

/** The Next service cell: amber when it's due, with words that say so too. */
function NextService({ item, now }: { item: Equipment; now: Date }) {
  return (
    <span className={cn(item.serviceDue && "font-medium text-warning")}>
      {nextServiceLabel(item, now)}
      {item.serviceDue && <span className="sr-only">: service due</span>}
    </span>
  );
}

function Register() {
  const { data: equipment } = useEquipmentList();
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, select] = useUrlParam("equipment");
  const desktop = useIsDesktop();
  const now = new Date();

  const shown = equipment.filter((item) => filter === "all" || item.status === filter);
  const selected =
    equipment.find((item) => item.id === selectedId) ?? (desktop ? shown[0] : undefined);
  // On a phone, keep showing the last machine while its drawer slides shut.
  const [sheetItem, setSheetItem] = useState(selected);
  if (selected && selected.id !== sheetItem?.id) setSheetItem(selected);

  const chips = (
    <ChipGroup
      value={filter}
      onValueChange={(value) => setFilter(value as Filter)}
      aria-label="Filter by status"
      className="max-md:scrollbar-none max-md:flex-nowrap max-md:overflow-x-auto"
    >
      {FILTERS.map((value) => (
        <Chip
          key={value}
          value={value}
          count={
            value === "all"
              ? equipment.length
              : equipment.filter((item) => item.status === value).length
          }
        >
          {value === "all" ? "All" : EQUIPMENT_STATUS[value].label}
        </Chip>
      ))}
    </ChipGroup>
  );

  return (
    <>
      {chips}
      <div className="flex flex-wrap items-start gap-4">
        <Card className="@container min-w-0 flex-[3_1_38rem]" aria-label="Equipment register">
          {shown.length === 0 ? (
            <EmptyState
              icon={<Forklift />}
              title={
                filter === "all"
                  ? "No equipment yet"
                  : `Nothing ${EQUIPMENT_STATUS[filter].label.toLowerCase()}`
              }
              description={
                filter === "all"
                  ? "Add the plant you own or hire, and where it is."
                  : "No equipment has that status right now."
              }
              action={
                filter !== "all" && (
                  <Button size="sm" onClick={() => setFilter("all")}>
                    Show all
                  </Button>
                )
              }
            />
          ) : (
            <>
              <ul className="md:hidden">
                {shown.map((item) => (
                  <li key={item.id} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      onClick={() => select(item.id)}
                      className="flex w-full flex-col gap-1 px-4.5 py-3.5 text-left transition-colors hover:bg-hover"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="font-medium">{item.name}</span>
                        <EquipmentStatusBadge status={item.status} />
                      </span>
                      <span className="text-sm text-ink-3">
                        <span className="font-mono">{item.code}</span> · {item.location.name}
                      </span>
                      <span className="text-sm text-ink-2">
                        Next service: <NextService item={item} now={now} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              <Table className="min-w-150 max-md:hidden">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">ID</TableHead>
                    <TableHead>Equipment</TableHead>
                    <TableHead className="hidden @[46rem]:table-cell">Location</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead numeric>Next service</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((item) => {
                    const isSelected = item.id === selected?.id;
                    return (
                      <TableRow
                        key={item.id}
                        data-state={isSelected ? "selected" : undefined}
                        onClick={() => select(item.id)}
                        className="cursor-pointer"
                      >
                        <TableCell className="font-mono text-sm text-ink-2">{item.code}</TableCell>
                        <TableCell className="py-2.5">
                          {/* The row is clickable; this button is what a keyboard reaches. */}
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            onClick={(event) => {
                              event.stopPropagation();
                              select(item.id);
                            }}
                            className="rounded-sm text-left font-medium"
                          >
                            {item.name}
                          </button>
                          <div className="text-sm text-ink-3">
                            {formatOwnership(item)}
                            {/* Where the Location column has been dropped, say it here. */}
                            <span className="@[46rem]:hidden"> · {item.location.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-ink-2 @[46rem]:table-cell">
                          {item.location.name}
                        </TableCell>
                        <TableCell>
                          <EquipmentStatusBadge status={item.status} />
                        </TableCell>
                        <TableCell numeric className="text-ink-2">
                          <NextService item={item} now={now} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </>
          )}
        </Card>

        {desktop && selected && (
          <Card className="min-w-0 flex-[2_1_22rem]" aria-label={selected.name}>
            <QueryBoundary key={selected.id} fallback={<EquipmentPanelSkeleton />}>
              <EquipmentPanel id={selected.id} />
            </QueryBoundary>
          </Card>
        )}
      </div>

      {/* On a phone the selected machine opens over the list. */}
      {!desktop && (
        <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
          <SheetContent aria-describedby={undefined}>
            {sheetItem && (
              <>
                <SheetHeader>
                  <SheetTitle>{sheetItem.name}</SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto">
                  <QueryBoundary key={sheetItem.id} fallback={<EquipmentPanelSkeleton />}>
                    <EquipmentPanel id={sheetItem.id} showTitle={false} />
                  </QueryBoundary>
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}
