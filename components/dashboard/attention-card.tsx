"use client";

import { CircleCheck, MessageSquareDashed, Package, Receipt, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { QueryBoundary } from "@/components/data/query-boundary";
import { formatQuantity, suggestedOrder } from "@/components/inventory/inventory-status";
import { projectHref } from "@/components/projects/project-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  List,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemIcon,
  ListItemTitle,
} from "@/components/ui/list";
import { ListSkeleton } from "@/components/ui/skeleton";
import type { AttentionItem } from "@/lib/api/types";
import {
  daysBetween,
  formatCount,
  formatMoney,
  formatNumber,
  formatRelativeDay,
} from "@/lib/format";
import { useDashboardSummary } from "@/lib/queries/dashboard";
import { useUiStore } from "@/store/ui.store";

export function AttentionCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
        <CardAction>
          <QueryBoundary fallback={null} errorFallback={() => null}>
            <AttentionCount />
          </QueryBoundary>
        </CardAction>
      </CardHeader>
      <QueryBoundary fallback={<ListSkeleton rows={4} />}>
        <AttentionList />
      </QueryBoundary>
    </Card>
  );
}

function AttentionCount() {
  const { data } = useDashboardSummary();
  return data.attention.length > 0 ? <Badge>{data.attention.length}</Badge> : null;
}

function AttentionList() {
  const { data } = useDashboardSummary();
  const now = new Date();

  if (data.attention.length === 0) {
    return (
      <EmptyState
        icon={<CircleCheck />}
        title="Nothing needs you right now"
        description="Quiet sites, low stock and overdue invoices show up here."
      />
    );
  }

  return (
    <List>
      {data.attention.map((item) => {
        const view = describeAttention(item, now);
        return (
          <ListItem key={item.id}>
            <ListItemIcon className={view.tone === "danger" ? "text-danger" : "text-warning"}>
              <view.icon />
            </ListItemIcon>
            <ListItemContent>
              <ListItemTitle>{view.title}</ListItemTitle>
              <ListItemDescription>{view.description}</ListItemDescription>
            </ListItemContent>
            {"href" in view.action ? (
              <Button asChild size="sm">
                <Link href={view.action.href}>{view.action.label}</Link>
              </Button>
            ) : (
              <Button size="sm" onClick={view.action.onClick}>
                {view.action.label}
              </Button>
            )}
          </ListItem>
        );
      })}
    </List>
  );
}

interface AttentionView {
  icon: LucideIcon;
  tone: "warning" | "danger";
  title: string;
  description: string;
  /** A link to where it's dealt with, or a button that deals with it right here. */
  action: { label: string; href: string } | { label: string; onClick: () => void };
}

/**
 * Turns the API's facts into words. `item.kind` narrows the union, so each
 * case sees only its own fields; the `never` at the end fails to compile if
 * the API grows a kind this doesn't handle yet.
 */
function describeAttention(item: AttentionItem, now: Date): AttentionView {
  switch (item.kind) {
    case "low_stock": {
      const out = item.quantity === 0;
      return {
        icon: Package,
        tone: out ? "danger" : "warning",
        title: out ? `${item.item.name} is out of stock` : `${item.item.name} running low`,
        description: [
          item.location.name,
          `${formatQuantity(item.quantity, item.item.unit)}, reorder at ${formatNumber(item.reorderLevel)}`,
          item.othersLow > 0 && `${formatCount(item.othersLow, "more item")} low`,
        ]
          .filter(Boolean)
          .join(" · "),
        // Straight to a purchase order for it, without leaving the dashboard.
        action: {
          label: "Reorder",
          onClick: () =>
            useUiStore.getState().openPurchaseOrder({
              itemId: item.item.id,
              deliverToId: item.location.id,
              quantity: suggestedOrder(item),
            }),
        },
      };
    }
    case "overdue_invoice": {
      const days = daysBetween(item.dueDate, now);
      return {
        icon: Receipt,
        tone: "danger",
        title: `${item.invoice.number} is ${formatCount(days, "day")} overdue`,
        description: `${item.client.name} · ${formatMoney(item.balance)}`,
        action: { label: "Chase", href: `/invoices?invoice=${item.invoice.id}` },
      };
    }
    case "quiet_site": {
      const last = item.lastReportAt
        ? `Last report ${formatRelativeDay(item.lastReportAt, now)}`
        : "No reports yet";
      return {
        icon: MessageSquareDashed,
        tone: "warning",
        title: `No news from ${item.project.name}`,
        description: [
          last,
          item.othersQuiet > 0 && `${formatCount(item.othersQuiet, "more site")} quiet`,
        ]
          .filter(Boolean)
          .join(" · "),
        action: { label: "Open", href: projectHref(item.project.id, "reports") },
      };
    }
    default: {
      const unhandled: never = item;
      return unhandled;
    }
  }
}
