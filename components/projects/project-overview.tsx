"use client";

import { Check, CircleCheck, Package, Warehouse } from "lucide-react";
import Link from "next/link";
import { QueryBoundary } from "@/components/data/query-boundary";
import { EditSiteDetails, LogIssue } from "@/components/projects/project-forms";
import {
  byUrgency,
  formatQuantity,
  StockStateBadge,
} from "@/components/inventory/inventory-status";
import { ProgressCard } from "@/components/projects/project-progress";
import { useProjectId } from "@/components/projects/project-link";
import { ISSUE_SEVERITY } from "@/components/projects/project-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DescriptionItem, DescriptionList } from "@/components/ui/description-list";
import { EmptyState } from "@/components/ui/empty-state";
import {
  List,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemTitle,
} from "@/components/ui/list";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { formatRelativeDay } from "@/lib/format";
import { useProject, useProjectIssues, useResolveIssue } from "@/lib/queries/projects";
import { useStockLevels } from "@/lib/queries/inventory";
import { capitalize } from "@/lib/utils";

/** A project's first tab: where the site is and how it got there, what's wrong, what's on site. */
export function ProjectOverview() {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="flex min-w-0 flex-[2_1_35rem] flex-col gap-4">
        <ProgressCard />
        <IssuesCard />
      </div>
      <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4">
        <SiteDetailsCard />
        <MaterialsCard />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Issues
// ---------------------------------------------------------------------------

function IssuesCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Open issues</CardTitle>
        <CardAction>
          <LogIssue />
        </CardAction>
      </CardHeader>
      <QueryBoundary fallback={<ListSkeleton rows={3} />}>
        <IssueList />
      </QueryBoundary>
    </Card>
  );
}

function IssueList() {
  const id = useProjectId();
  const { data: issues } = useProjectIssues(id);
  // Here, not on the row: the row goes as soon as it's resolved, and this stays to say so.
  const resolve = useResolveIssue(id);
  const now = new Date();

  if (issues.length === 0) {
    return (
      <EmptyState
        icon={<CircleCheck />}
        title="No open issues"
        description="Problems logged on site show here until they're resolved."
        className="py-8"
      />
    );
  }

  return (
    <List>
      {issues.map((issue) => {
        const severity = ISSUE_SEVERITY[issue.severity];
        const detail = [issue.description, issue.assignee && `Assigned to ${issue.assignee.name}`]
          .filter(Boolean)
          .join(" · ");
        return (
          <ListItem key={issue.id} className="items-start">
            {/* Wide enough for "Medium", so the titles beside them line up. */}
            <Badge tone={severity.tone} className="mt-px w-19 justify-center">
              {severity.label}
            </Badge>
            <ListItemContent>
              <ListItemTitle>{issue.title}</ListItemTitle>
              {detail && <ListItemDescription>{detail}</ListItemDescription>}
            </ListItemContent>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <time dateTime={issue.raisedAt} className="text-sm text-ink-3">
                {capitalize(formatRelativeDay(issue.raisedAt, now))}
              </time>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Resolve: ${issue.title}`}
                onClick={() =>
                  resolve.mutate(issue.id, {
                    onSuccess: () => toast.success("Issue resolved", { description: issue.title }),
                    onError: () =>
                      toast.error("It wasn't resolved", {
                        description: "It's back on the list. Try again.",
                      }),
                  })
                }
              >
                <Check />
                Resolve
              </Button>
            </div>
          </ListItem>
        );
      })}
    </List>
  );
}

// ---------------------------------------------------------------------------
// Site details
// ---------------------------------------------------------------------------

function SiteDetailsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Site details</CardTitle>
        <CardAction>
          <EditSiteDetails />
        </CardAction>
      </CardHeader>
      <QueryBoundary
        fallback={
          <CardContent className="flex flex-col gap-3.5">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-4" />
            ))}
          </CardContent>
        }
      >
        <SiteDetails />
      </QueryBoundary>
    </Card>
  );
}

function SiteDetails() {
  const { data: project } = useProject(useProjectId());
  const none = (text: string) => <span className="text-ink-3">{text}</span>;
  return (
    <CardContent>
      <DescriptionList termWidth="8.125rem">
        <DescriptionItem label="Project code">
          <span className="font-mono text-sm">{project.code}</span>
        </DescriptionItem>
        <DescriptionItem label="Client">
          {project.client?.name ?? "Own development"}
        </DescriptionItem>
        <DescriptionItem label="Scope">{project.scope}</DescriptionItem>
        <DescriptionItem label="Contract">{project.contractType}</DescriptionItem>
        <DescriptionItem label="Building permit">
          {project.permitNumber ? (
            <span className="font-mono text-sm">{project.permitNumber}</span>
          ) : (
            none("None on record")
          )}
        </DescriptionItem>
        <DescriptionItem label="Site engineer">
          {project.siteEngineer?.name ?? none("Not assigned")}
        </DescriptionItem>
        <DescriptionItem label="Store">
          {project.store?.name ?? none("No site store")}
        </DescriptionItem>
      </DescriptionList>
    </CardContent>
  );
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

function MaterialsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Materials on site</CardTitle>
        <CardAction>
          <Button asChild size="sm">
            <Link href="/inventory">Inventory</Link>
          </Button>
        </CardAction>
      </CardHeader>
      <QueryBoundary fallback={<ListSkeleton rows={4} />}>
        <Materials />
      </QueryBoundary>
    </Card>
  );
}

/**
 * Stock is kept by store, so this needs the project's store before it can
 * ask for the stock: a dependent query. The project is nearly always cached
 * by then (the header asked for it first), so in practice it's one request.
 */
function Materials() {
  const { data: project } = useProject(useProjectId());

  if (!project.store) {
    return (
      <EmptyState
        icon={<Warehouse />}
        title="No store on this site"
        description="Materials are tracked here once the site has a store."
        className="py-8"
      />
    );
  }
  return <StoreStock storeId={project.store.id} />;
}

function StoreStock({ storeId }: { storeId: string }) {
  const { data: levels } = useStockLevels({ locationId: storeId });

  if (levels.length === 0) {
    return (
      <EmptyState
        icon={<Package />}
        title="Nothing in stock here"
        description="Deliveries to this site's store show here."
        className="py-8"
      />
    );
  }

  return (
    <List>
      {[...levels].sort(byUrgency).map((level) => (
        <ListItem key={level.id}>
          <ListItemContent>
            <ListItemTitle>{level.item.name}</ListItemTitle>
            <ListItemDescription>
              Reorder at {formatQuantity(level.reorderLevel, level.item.unit)}
            </ListItemDescription>
          </ListItemContent>
          <span className="shrink-0 text-md font-medium tabular-nums">
            {formatQuantity(level.quantity, level.item.unit)}
          </span>
          <StockStateBadge level={level} />
        </ListItem>
      ))}
    </List>
  );
}
