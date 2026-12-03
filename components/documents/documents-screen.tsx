"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  DocumentList,
  ownerKey,
  ownerName,
  parseOwnerKey,
  RECORD_LABEL,
  UploadDocuments,
} from "@/components/documents/document-list";
import { Card, CardContent } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { useUrlParam } from "@/hooks/use-url-param";
import type { DocumentOwnerCount, RecordType } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { findNavItem } from "@/lib/nav";
import { useDocumentOwners } from "@/lib/queries/documents";

/**
 * Every file the company keeps, by what it's filed under: the company's own,
 * and each project's, supplier's, client's and person's. Files attached to a
 * note or a site report land here too. The one being looked at is in the URL
 * (?owner=project:prj_lekki), so it can be linked to.
 */
export function DocumentsScreen() {
  return (
    <>
      <PageHeader
        title="Documents"
        description={findNavItem("/documents")?.description}
        actions={<UploadDocuments primary />}
      />
      <QueryBoundary fallback={<ScreenSkeleton />}>
        <Browser />
      </QueryBoundary>
    </>
  );
}

function ScreenSkeleton() {
  return (
    <div className="flex flex-col gap-4 md:flex-row">
      <Skeleton className="h-64 w-full md:w-64" />
      <Card className="flex-1">
        <CardContent>
          <ListSkeleton rows={6} />
        </CardContent>
      </Card>
    </div>
  );
}

const GROUPS: RecordType[] = ["project", "supplier", "client", "staff"];

function Browser() {
  const { data: owners } = useDocumentOwners();
  const [key, setKey] = useUrlParam("owner");
  const [search, setSearch] = useState("");
  const owner = parseOwnerKey(key);
  const total = owners.reduce((sum, entry) => sum + entry.count, 0);
  const selected = owners.find((entry) => owner && ownerKey(asFilter(entry)) === ownerKey(owner));

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
      {/* Phone: a picker above the list. From the breakpoint up: a list beside it. */}
      <div className="md:hidden">
        <Select
          aria-label="Filed under"
          value={key ?? ""}
          onChange={(event) => setKey(event.target.value || null)}
        >
          <option value="">All documents · {formatNumber(total)}</option>
          {owners.map((entry) => (
            <option key={ownerKey(asFilter(entry))} value={ownerKey(asFilter(entry))}>
              {ownerName(entry.owner)} · {formatNumber(entry.count)}
            </option>
          ))}
        </Select>
      </div>

      <nav
        aria-label="Filed under"
        className="hidden w-64 shrink-0 flex-col gap-4 md:sticky md:top-20 md:flex"
      >
        <OwnerLink active={!owner} count={total} onSelect={() => setKey(null)}>
          All documents
        </OwnerLink>
        {owners.some((entry) => entry.owner.type === "company") && (
          <OwnerLink
            active={owner?.type === "company"}
            count={owners.find((entry) => entry.owner.type === "company")?.count ?? 0}
            onSelect={() => setKey("company")}
          >
            Company
          </OwnerLink>
        )}
        {GROUPS.map((type) => {
          const group = owners.filter((entry) => entry.owner.type === type);
          if (group.length === 0) return null;
          return (
            <div key={type} className="flex flex-col gap-0.5">
              <p className="px-2.5 pb-1 text-2xs font-medium tracking-wide text-ink-3 uppercase">
                {RECORD_LABEL[type].many}
              </p>
              {group.map((entry) => {
                const filter = asFilter(entry);
                return (
                  <OwnerLink
                    key={ownerKey(filter)}
                    active={Boolean(owner) && ownerKey(filter) === ownerKey(owner!)}
                    count={entry.count}
                    onSelect={() => setKey(ownerKey(filter))}
                  >
                    {ownerName(entry.owner)}
                  </OwnerLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      <Card className="min-w-0 flex-1">
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {selected ? ownerName(selected.owner) : owner ? "Documents" : "All documents"}
            </h2>
            <InputGroup className="w-full sm:w-72">
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                placeholder="Search by name"
                aria-label="Search documents by name"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </InputGroup>
          </div>
          <QueryBoundary fallback={<ListSkeleton rows={6} />}>
            <DocumentList key={key ?? "all"} owner={owner} search={search} showOwner={!owner} />
          </QueryBoundary>
        </CardContent>
      </Card>
    </div>
  );
}

const asFilter = ({ owner }: DocumentOwnerCount) =>
  owner.type === "company" ? ({ type: "company" } as const) : { type: owner.type, id: owner.id };

function OwnerLink({
  active,
  count,
  onSelect,
  children,
}: {
  active: boolean;
  count: number;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-md hover:bg-hover",
        active && "bg-hover font-medium",
      )}
    >
      <span className="truncate">{children}</span>
      <span className="shrink-0 text-sm text-ink-3 tabular-nums">{formatNumber(count)}</span>
    </button>
  );
}
