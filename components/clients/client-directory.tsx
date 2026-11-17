"use client";

import { Search, UsersRound, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { ClientPanel, ClientPanelSkeleton } from "@/components/clients/client-panel";
import { CLIENT_KINDS } from "@/components/clients/clients-header";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, ChipGroup } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input";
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
import type { ClientKind, ClientSummary } from "@/lib/api/types";
import { formatDate, formatMoney, formatMoneyCompact, formatRelativeDay } from "@/lib/format";
import { capitalize } from "@/lib/utils";
import { useClients } from "@/lib/queries/clients";

/*
 * Tens of clients, so the directory loads whole and filters in the browser.
 * The selected one is in the URL (?client=cli_crestview): a unit's buyer, an
 * invoice's client and Ctrl K all link straight to them.
 */

type Filter = "all" | ClientKind;

export function ClientDirectory() {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  return (
    <>
      <InputGroup className="w-full md:w-80">
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, project or unit"
          aria-label="Search clients"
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
      <QueryBoundary fallback={<DirectorySkeleton />}>
        <Directory query={deferredQuery} onClearSearch={() => setQuery("")} />
      </QueryBoundary>
    </>
  );
}

function DirectorySkeleton() {
  return (
    <>
      <div className="flex gap-2">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-32 rounded-full md:h-8.5" />
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <Card className="flex-[3_1_38rem]">
          <TableSkeleton rows={8} columns={4} />
        </Card>
        <Card className="flex-[2_1_22rem] max-md:hidden">
          <ClientPanelSkeleton />
        </Card>
      </div>
    </>
  );
}

function matches(client: ClientSummary, words: string[]) {
  const text = [client.name, client.contact ?? "", ...client.links.map((link) => link.name)]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

/** "Ikoyi Crest Towers", or "Lekki Palms Residences · A-03 +2". */
function linkedTo(client: ClientSummary) {
  const [first, ...rest] = client.links;
  if (!first) return "—";
  return rest.length ? `${first.name} +${rest.length}` : first.name;
}

/** Owes, overdue, or paid up. */
function Standing({ client }: { client: ClientSummary }) {
  if (client.overdue > 0)
    return <Badge tone="danger">{formatMoneyCompact(client.overdue)} overdue</Badge>;
  if (client.outstanding > 0) return <Badge tone="success">Not yet due</Badge>;
  return <Badge tone="neutral">Paid up</Badge>;
}

function Directory({ query, onClearSearch }: { query: string; onClearSearch: () => void }) {
  const { data: clients } = useClients();
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, select] = useUrlParam("client");
  const desktop = useIsDesktop();
  const now = new Date();

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const searched = clients.filter((client) => matches(client, words));
  // Who owes most first: they're the ones most often looked up.
  const shown = searched
    .filter((client) => filter === "all" || client.kind === filter)
    .sort((a, b) => b.outstanding - a.outstanding || a.name.localeCompare(b.name));
  const selected =
    clients.find((client) => client.id === selectedId) ?? (desktop ? shown[0] : undefined);
  const [sheetClient, setSheetClient] = useState(selected);
  if (selected && selected.id !== sheetClient?.id) setSheetClient(selected);

  return (
    <>
      <ChipGroup
        value={filter}
        onValueChange={(value) => setFilter(value as Filter)}
        aria-label="Client type"
        className="max-md:scrollbar-none max-md:flex-nowrap max-md:overflow-x-auto"
      >
        <Chip value="all" count={searched.length}>
          All
        </Chip>
        {(Object.keys(CLIENT_KINDS) as ClientKind[]).map((kind) => (
          <Chip
            key={kind}
            value={kind}
            count={searched.filter((client) => client.kind === kind).length}
          >
            {CLIENT_KINDS[kind].plural}
          </Chip>
        ))}
      </ChipGroup>

      <div className="flex flex-wrap items-start gap-4">
        <Card className="@container min-w-0 flex-[3_1_38rem]" aria-label="Client list">
          {shown.length === 0 ? (
            <EmptyState
              icon={<UsersRound />}
              title="No clients match"
              description="Try another name, project or unit."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClearSearch();
                    setFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <ul className="md:hidden">
                {shown.map((client) => (
                  <li key={client.id} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      onClick={() => select(client.id)}
                      className="flex w-full items-start gap-3 px-4.5 py-3.5 text-left transition-colors hover:bg-hover"
                    >
                      <Avatar name={client.name} />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex items-start justify-between gap-3">
                          <span className="font-medium">{client.name}</span>
                          <span className="font-medium tabular-nums">
                            {formatMoneyCompact(client.outstanding)}
                          </span>
                        </span>
                        <span className="text-sm text-ink-3">{linkedTo(client)}</span>
                        <Standing client={client} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              <Table className="min-w-150 max-md:hidden">
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead>Linked to</TableHead>
                    <TableHead numeric>Outstanding</TableHead>
                    <TableHead className="hidden @[44rem]:table-cell">Last contact</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((client) => {
                    const isSelected = client.id === selected?.id;
                    return (
                      <TableRow
                        key={client.id}
                        data-state={isSelected ? "selected" : undefined}
                        onClick={() => select(client.id)}
                        className="cursor-pointer"
                      >
                        <TableCell className="py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={client.name} />
                            <div className="min-w-0">
                              <button
                                type="button"
                                aria-pressed={isSelected}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  select(client.id);
                                }}
                                className="rounded-sm text-left font-medium"
                              >
                                {client.name}
                              </button>
                              <div className="text-sm text-ink-3">
                                {CLIENT_KINDS[client.kind].label}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-ink-2">{linkedTo(client)}</TableCell>
                        <TableCell numeric>
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-medium" title={formatMoney(client.outstanding)}>
                              {formatMoneyCompact(client.outstanding)}
                            </span>
                            <Standing client={client} />
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-sm text-ink-2 @[44rem]:table-cell">
                          {client.lastContact ? (
                            <span title={formatDate(client.lastContact)}>
                              {capitalize(formatRelativeDay(client.lastContact, now))}
                            </span>
                          ) : (
                            "—"
                          )}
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
            <QueryBoundary key={selected.id} fallback={<ClientPanelSkeleton />}>
              <ClientPanel id={selected.id} />
            </QueryBoundary>
          </Card>
        )}
      </div>

      {!desktop && (
        <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
          <SheetContent aria-describedby={undefined}>
            {sheetClient && (
              <>
                <SheetHeader>
                  <SheetTitle>{sheetClient.name}</SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto">
                  <QueryBoundary key={sheetClient.id} fallback={<ClientPanelSkeleton />}>
                    <ClientPanel id={sheetClient.id} showTitle={false} />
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
