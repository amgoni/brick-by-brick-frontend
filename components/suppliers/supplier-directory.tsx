"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Search, Truck, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { SupplierPanel, SupplierPanelSkeleton } from "@/components/suppliers/supplier-panel";
import { formatOnTime, SupplierStatusBadge } from "@/components/suppliers/supplier-status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, ChipGroup } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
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
import type { Supplier } from "@/lib/api/types";
import { formatMoneyCompact, formatMoney } from "@/lib/format";
import { inventoryQueries } from "@/lib/queries/inventory";
import { supplierQueries } from "@/lib/queries/suppliers";

/*
 * Tens of suppliers, not thousands, so the list loads whole and filters in
 * the browser, like projects. The selected one is in the URL
 * (?supplier=sup_apex), so Ctrl K and links can open it.
 */

/** The Suppliers tab: the directory, and the selected supplier beside it. */
export function SupplierDirectory() {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <InputGroup className="w-full md:w-80">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search suppliers or contacts"
            aria-label="Search suppliers"
            className="[&::-webkit-search-cancel-button]:appearance-none"
          />
          {query && (
            <InputGroupAddon>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Clear search"
                onClick={() => setQuery("")}
              >
                <X />
              </Button>
            </InputGroupAddon>
          )}
        </InputGroup>
      </div>
      <QueryBoundary fallback={<DirectorySkeleton />}>
        <DirectoryResults query={deferredQuery} onClearSearch={() => setQuery("")} />
      </QueryBoundary>
    </>
  );
}

function DirectorySkeleton() {
  return (
    <>
      <div className="flex gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-28 rounded-full md:h-8.5" />
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <Card className="flex-[3_1_38rem]">
          <TableSkeleton rows={8} columns={5} />
        </Card>
        <Card className="flex-[2_1_21rem] max-md:hidden">
          <SupplierPanelSkeleton />
        </Card>
      </div>
    </>
  );
}

/** Every word typed has to appear in the name, the contact or the category. */
function matches(supplier: Supplier, words: string[]): boolean {
  const text = [supplier.name, supplier.contact ?? "", supplier.category].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}

function DirectoryResults({ query, onClearSearch }: { query: string; onClearSearch: () => void }) {
  const [{ data: suppliers }, { data: settings }] = useSuspenseQueries({
    queries: [supplierQueries.list(), inventoryQueries.purchasingSettings()],
  });
  const [category, setCategory] = useState("all");
  const [selectedId, select] = useUrlParam("supplier");
  const desktop = useIsDesktop();
  const year = new Date().getFullYear();

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const searched = suppliers.filter((supplier) => matches(supplier, words));
  // Biggest accounts first: they're the ones most often looked up.
  const shown = searched
    .filter((supplier) => category === "all" || supplier.category === category)
    .sort((a, b) => b.spendThisYear - a.spendThisYear);
  const selected =
    suppliers.find((supplier) => supplier.id === selectedId) ?? (desktop ? shown[0] : undefined);
  // On a phone, keep showing the last supplier while its drawer slides shut.
  const [sheetSupplier, setSheetSupplier] = useState(selected);
  if (selected && selected.id !== sheetSupplier?.id) setSheetSupplier(selected);

  const chips = (
    <ChipGroup
      value={category}
      onValueChange={setCategory}
      aria-label="Category"
      className="max-md:scrollbar-none max-md:flex-nowrap max-md:overflow-x-auto"
    >
      <Chip value="all" count={searched.length}>
        All
      </Chip>
      {settings.supplierCategories.map((name) => (
        <Chip
          key={name}
          value={name}
          count={searched.filter((supplier) => supplier.category === name).length}
        >
          {name}
        </Chip>
      ))}
    </ChipGroup>
  );

  if (shown.length === 0) {
    return (
      <>
        {chips}
        <Card>
          <EmptyState
            icon={<Truck />}
            title="No suppliers match"
            description="Try another name, or another category."
            action={
              <Button
                size="sm"
                onClick={() => {
                  onClearSearch();
                  setCategory("all");
                }}
              >
                Clear filters
              </Button>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      {chips}
      <div className="flex flex-wrap items-start gap-4">
        {/* A container, so the table can drop its Category column when the card is narrow. */}
        <Card className="@container min-w-0 flex-[3_1_38rem]" aria-label="Supplier list">
          <ul className="md:hidden">
            {shown.map((supplier) => (
              <li key={supplier.id} className="border-b border-line last:border-b-0">
                <button
                  type="button"
                  onClick={() => select(supplier.id)}
                  className="flex w-full flex-col gap-1 px-4.5 py-3.5 text-left transition-colors hover:bg-hover"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-medium">{supplier.name}</span>
                    <SupplierStatusBadge status={supplier.status} />
                  </span>
                  <span className="text-sm text-ink-3">
                    {[supplier.category, supplier.contact].filter(Boolean).join(" · ")}
                  </span>
                  <span className="flex items-baseline justify-between gap-3 text-md">
                    <span className="text-ink-2">On time: {formatOnTime(supplier.onTimeRate)}</span>
                    <span className="font-medium tabular-nums">
                      {formatMoneyCompact(supplier.spendThisYear)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <Table className="min-w-140 max-md:hidden">
            <TableHeader>
              <TableRow>
                <TableHead>Supplier</TableHead>
                <TableHead className="hidden @[42rem]:table-cell">Category</TableHead>
                <TableHead numeric>Spend {year}</TableHead>
                <TableHead>On-time delivery</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((supplier) => {
                const isSelected = supplier.id === selected?.id;
                return (
                  <TableRow
                    key={supplier.id}
                    data-state={isSelected ? "selected" : undefined}
                    onClick={() => select(supplier.id)}
                    className="cursor-pointer"
                  >
                    <TableCell className="py-2.5">
                      {/* The row is clickable; this button is what a keyboard reaches. */}
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={(event) => {
                          event.stopPropagation();
                          select(supplier.id);
                        }}
                        className="rounded-sm text-left font-medium"
                      >
                        {supplier.name}
                      </button>
                      <div className="text-sm text-ink-3">
                        {supplier.contact ?? "No contact yet"}
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-ink-2 @[42rem]:table-cell">
                      {supplier.category}
                    </TableCell>
                    <TableCell numeric className="font-medium">
                      <span title={formatMoney(supplier.spendThisYear)}>
                        {formatMoneyCompact(supplier.spendThisYear)}
                      </span>
                    </TableCell>
                    <TableCell className="w-32">
                      {supplier.onTimeRate === null ? (
                        <span className="text-sm text-ink-3">No history</span>
                      ) : (
                        <Progress
                          value={supplier.onTimeRate * 100}
                          showValue
                          aria-label={`${supplier.name}, deliveries on time`}
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      <SupplierStatusBadge status={supplier.status} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>

        {desktop && selected && (
          <Card className="min-w-0 flex-[2_1_21rem]" aria-label={selected.name}>
            <QueryBoundary key={selected.id} fallback={<SupplierPanelSkeleton />}>
              <SupplierPanel id={selected.id} />
            </QueryBoundary>
          </Card>
        )}
      </div>

      {/* On a phone the selected supplier opens over the list. */}
      {!desktop && (
        <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
          <SheetContent aria-describedby={undefined}>
            {sheetSupplier && (
              <>
                <SheetHeader>
                  <SheetTitle>{sheetSupplier.name}</SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto">
                  <QueryBoundary key={sheetSupplier.id} fallback={<SupplierPanelSkeleton />}>
                    <SupplierPanel id={sheetSupplier.id} showTitle={false} />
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
