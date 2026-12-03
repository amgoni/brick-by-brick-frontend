"use client";

import { Search, Users, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { PERSON_PARAM, StaffPanel } from "@/components/staff/staff-panel";
import { EMPLOYMENT } from "@/components/staff/staff-status";
import { Avatar } from "@/components/ui/avatar";
import { Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, ChipGroup } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EmploymentType, StaffMember } from "@/lib/api/types";
import { useUrlParam } from "@/hooks/use-url-param";
import { useStaff } from "@/lib/queries/staff";

/*
 * Tens of people, so the directory loads whole and filters in the browser.
 * Crews aren't listed one by one: their foreman stands for them here. A
 * person opens in a drawer, with their notes and documents.
 */

type Filter = "all" | EmploymentType;

export function StaffDirectory() {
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
          placeholder="Search name or role"
          aria-label="Search people"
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
        <StaffPanel />
      </QueryBoundary>
    </>
  );
}

function DirectorySkeleton() {
  return (
    <>
      <div className="flex gap-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-24 rounded-full md:h-8.5" />
        ))}
      </div>
      <Card>
        <TableSkeleton rows={10} columns={5} />
      </Card>
    </>
  );
}

function matches(person: StaffMember, words: string[]) {
  const text = `${person.name} ${person.role}`.toLowerCase();
  return words.every((word) => text.includes(word));
}

/** Their name, opening their drawer. A link to it, so it can be opened in a new tab too. */
function PersonLink({ person }: { person: StaffMember }) {
  const [, select, hrefWith] = useUrlParam(PERSON_PARAM);
  return (
    <a
      href={hrefWith(person.id)}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        select(person.id);
      }}
      className="font-medium hover:underline"
    >
      {person.name}
    </a>
  );
}

/** The place, linked to its project when it's a site. */
function Workplace({ person }: { person: StaffMember }) {
  if (person.workplace.kind !== "project") return <>{person.workplace.name}</>;
  return (
    <Link href={`/projects/${person.workplace.id}`} className="hover:underline">
      {person.workplace.name}
    </Link>
  );
}

function Directory({ query, onClearSearch }: { query: string; onClearSearch: () => void }) {
  const { data: people } = useStaff();
  const [filter, setFilter] = useState<Filter>("all");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const searched = people.filter((person) => matches(person, words));
  const shown = searched.filter((person) => filter === "all" || person.employment === filter);

  return (
    <>
      <ChipGroup
        value={filter}
        onValueChange={(value) => setFilter(value as Filter)}
        aria-label="Employment type"
        className="max-md:scrollbar-none max-md:flex-nowrap max-md:overflow-x-auto"
      >
        <Chip value="all" count={searched.length}>
          All
        </Chip>
        {(Object.keys(EMPLOYMENT) as EmploymentType[]).map((type) => (
          <Chip
            key={type}
            value={type}
            count={searched.filter((person) => person.employment === type).length}
          >
            {EMPLOYMENT[type]}
          </Chip>
        ))}
      </ChipGroup>

      <Card aria-label="Staff directory">
        {shown.length === 0 ? (
          <EmptyState
            icon={<Users />}
            title="Nobody matches"
            description="Try another name or role, or another type."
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
              {shown.map((person) => (
                <li
                  key={person.id}
                  className="flex items-start gap-3 border-b border-line px-4.5 py-3.5 last:border-b-0"
                >
                  <Avatar name={person.name} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <PersonLink person={person} />
                    <span className="text-sm text-ink-2">
                      {person.role} · {EMPLOYMENT[person.employment]}
                    </span>
                    <span className="text-sm text-ink-3">
                      <Workplace person={person} />
                      {person.phone && (
                        <>
                          {" · "}
                          <a
                            href={`tel:${person.phone.replace(/\s/g, "")}`}
                            className="tabular-nums"
                          >
                            {person.phone}
                          </a>
                        </>
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            <Table className="min-w-200 max-md:hidden">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Based at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((person) => (
                  <TableRow key={person.id}>
                    <TableCell className="py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={person.name} />
                        <div className="min-w-0">
                          <PersonLink person={person} />
                          {person.phone && (
                            <a
                              href={`tel:${person.phone.replace(/\s/g, "")}`}
                              className="text-sm text-ink-3 tabular-nums hover:underline"
                            >
                              {person.phone}
                            </a>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{person.role}</TableCell>
                    <TableCell>
                      <Tag>{EMPLOYMENT[person.employment]}</Tag>
                    </TableCell>
                    <TableCell className="text-ink-2">
                      <Workplace person={person} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </Card>
    </>
  );
}
