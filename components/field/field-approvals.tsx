"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { ConfirmDecisionDialog } from "@/components/approvals/decision";
import { QueryBoundary } from "@/components/data/query-boundary";
import { FieldHeader } from "@/components/field/field-shell";
import { Badge, Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, ChipGroup } from "@/components/ui/chip";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { ApprovalItem, ApprovalItemKind } from "@/lib/api/types";
import { formatDate, formatDateParts, formatMoney, formatRelativeDay } from "@/lib/format";
import { refreshApprovalCounts } from "@/lib/queries/dashboard";
import { useDocumentDecision } from "@/lib/queries/documents";
import { fieldQueries, useApprovalQueue } from "@/lib/queries/field";
import { useDecideMaterialRequest, useDecidePurchaseOrder } from "@/lib/queries/inventory";
import { useDecideVariationOrder } from "@/lib/queries/projects";
import { useTimesheetDecision } from "@/lib/queries/staff";

const KIND: Record<
  ApprovalItemKind,
  { label: string; no: string; commitsMoney: boolean; reason: boolean }
> = {
  drawing: { label: "Drawing", no: "Request changes", commitsMoney: false, reason: true },
  material_request: { label: "Material request", no: "Reject", commitsMoney: false, reason: false },
  timesheet: { label: "Timesheet", no: "Query", commitsMoney: true, reason: true },
  purchase_order: { label: "Purchase order", no: "Reject", commitsMoney: true, reason: false },
  variation_order: { label: "Variation order", no: "Reject", commitsMoney: true, reason: false },
};

type Filter = "all" | "drawings" | "materials" | "timesheets" | "orders";
const FILTERS: { value: Filter; label: string; kinds: ApprovalItemKind[] }[] = [
  {
    value: "all",
    label: "All",
    kinds: ["drawing", "material_request", "timesheet", "purchase_order", "variation_order"],
  },
  { value: "drawings", label: "Drawings", kinds: ["drawing"] },
  { value: "materials", label: "Materials", kinds: ["material_request"] },
  { value: "timesheets", label: "Timesheets", kinds: ["timesheet"] },
  { value: "orders", label: "Orders", kinds: ["purchase_order", "variation_order"] },
];

type Outcome = "approved" | "declined";

export function FieldApprovals() {
  return (
    <QueryBoundary
      fallback={
        <>
          <FieldHeader>
            <Skeleton className="h-6 w-32" />
          </FieldHeader>
          <div className="flex flex-col gap-3 p-4">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-40 rounded-xl" />
            ))}
          </div>
        </>
      }
    >
      <Queue />
    </QueryBoundary>
  );
}

/** "Week of 2026-11-02" from the server reads as "Week of 2 Nov" here. */
const refLabel = (item: ApprovalItem) =>
  item.ref.replace(/(\d{4}-\d{2}-\d{2})/, (date) => {
    const parts = formatDateParts(date);
    return `${parts.day} ${parts.month}`;
  });

/** What to call it in a message: a timesheet by its crew, anything else by its reference. */
const nameOf = (item: ApprovalItem) => (item.kind === "timesheet" ? item.title : refLabel(item));

/*
 * Everything waiting for a decision. The dialogs, and the decisions
 * themselves, live here rather than on the cards: a decision turns a card's
 * buttons into a badge, and the answer has to land somewhere still mounted.
 */
function Queue() {
  const queryClient = useQueryClient();
  const { data } = useApprovalQueue();
  const [filter, setFilter] = useState<Filter>("all");
  // Decided in this visit: kept on screen with the outcome, though the server's dropped them.
  const [decided, setDecided] = useState<Record<string, { item: ApprovalItem; outcome: Outcome }>>(
    {},
  );
  const [confirming, setConfirming] = useState<ApprovalItem | null>(null);
  const [reasoning, setReasoning] = useState<ApprovalItem | null>(null);
  useLayoutEffect(
    () => () => {
      setConfirming(null);
      setReasoning(null);
    },
    [],
  );

  const material = useDecideMaterialRequest();
  const order = useDecidePurchaseOrder();
  const variation = useDecideVariationOrder();
  const timesheet = useTimesheetDecision();
  const drawing = useDocumentDecision();
  const pending = [material, order, variation, timesheet, drawing].some(
    (mutation) => mutation.isPending,
  );

  const shown = [
    ...data.items,
    ...Object.values(decided)
      .map((entry) => entry.item)
      .filter((item) => !data.items.some((waiting) => waiting.id === item.id)),
  ].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const kinds = (value: Filter) => FILTERS.find((entry) => entry.value === value)!.kinds;
  const waiting = (value: Filter) =>
    data.items.filter((item) => kinds(value).includes(item.kind)).length;
  const visible = shown.filter((item) => kinds(filter).includes(item.kind));
  const overLimit = (item: ApprovalItem) =>
    data.limit !== null && item.amount !== null && item.amount > data.limit;

  const done = (item: ApprovalItem, outcome: Outcome) => {
    setDecided((current) => ({ ...current, [item.id]: { item, outcome } }));
    setConfirming(null);
    setReasoning(null);
    void queryClient.invalidateQueries({ queryKey: fieldQueries.all() });
    void refreshApprovalCounts(queryClient);
    toast.success(
      `${nameOf(item)} ${outcome === "approved" ? "approved" : KIND[item.kind].no === "Query" ? "queried" : KIND[item.kind].no === "Reject" ? "rejected" : "sent back"}`,
    );
  };
  const failed = (item: ApprovalItem) => (error: unknown) =>
    toast.error(`${nameOf(item)} wasn't decided`, {
      description: error instanceof ApiError ? error.message : "Try again.",
    });

  const decide = (item: ApprovalItem, approve: boolean, reason?: string) => {
    const outcome: Outcome = approve ? "approved" : "declined";
    const handlers = { onSuccess: () => done(item, outcome), onError: failed(item) };
    const decision = approve ? "approve" : "reject";
    switch (item.kind) {
      case "material_request":
        return material.mutate({ id: item.id, decision }, handlers);
      case "purchase_order":
        return order.mutate({ id: item.id, decision }, handlers);
      case "variation_order":
        return variation.mutate({ id: item.id, decision }, handlers);
      case "timesheet":
        return timesheet.mutate(
          { id: item.id, action: approve ? "approve" : "query", reason },
          handlers,
        );
      case "drawing":
        return drawing.mutate(
          { id: item.id, decision: approve ? "approve" : "request-changes", note: reason },
          handlers,
        );
    }
  };

  const approve = (item: ApprovalItem) =>
    KIND[item.kind].commitsMoney ? setConfirming(item) : decide(item, true);
  const decline = (item: ApprovalItem) =>
    KIND[item.kind].reason ? setReasoning(item) : decide(item, false);

  return (
    <>
      <FieldHeader>
        <div className="min-w-0 leading-tight">
          <h1 className="text-lg font-semibold">Approvals</h1>
          <div className="text-xs text-ink-3">
            {data.limit === null
              ? "You approve above every limit"
              : `Your limit: ${formatMoney(data.limit)} per request`}
          </div>
        </div>
      </FieldHeader>
      <main className="flex flex-col gap-3 p-4 pb-6">
        <ChipGroup
          value={filter}
          onValueChange={(value) => setFilter(value as Filter)}
          aria-label="Show"
          className="scrollbar-none flex-nowrap overflow-x-auto"
        >
          {FILTERS.map((entry) => (
            <Chip key={entry.value} value={entry.value} count={waiting(entry.value)}>
              {entry.label}
            </Chip>
          ))}
        </ChipGroup>

        {visible.length === 0 && (
          <div className="flex flex-col items-center gap-1 py-12 text-center">
            <span className="text-lg font-semibold">All caught up</span>
            <span className="text-md text-ink-3">Nothing waiting here.</span>
          </div>
        )}

        {visible.map((item) => {
          const outcome = decided[item.id]?.outcome;
          const kind = KIND[item.kind];
          return (
            <Card key={`${item.kind}-${item.id}`} className="flex flex-col gap-2.5 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <Tag>{kind.label}</Tag>
                <span className="truncate font-mono text-sm text-ink-3">{refLabel(item)}</span>
              </div>
              <div>
                <div className="text-lg font-semibold">{item.title}</div>
                <div className="text-sm text-ink-3">
                  {item.from} · {formatRelativeDay(item.submittedAt)}
                  {item.site && ` · ${item.site.name}`}
                </div>
              </div>
              {(item.detail || item.amount !== null) && (
                <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2.5">
                  <span className="min-w-0 text-md text-ink-2">{item.detail}</span>
                  {item.amount !== null && (
                    <span className="shrink-0 font-semibold tabular-nums">
                      {formatMoney(item.amount)}
                    </span>
                  )}
                </div>
              )}
              {outcome ? (
                <Badge tone={outcome === "approved" ? "success" : "danger"}>
                  {outcome === "approved"
                    ? "Approved"
                    : kind.no === "Query"
                      ? "Queried"
                      : kind.no === "Reject"
                        ? "Rejected"
                        : "Changes requested"}
                </Badge>
              ) : overLimit(item) ? (
                <p className="text-sm text-ink-3">Over your limit: it goes to a Director.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button disabled={pending} onClick={() => decline(item)}>
                    <X />
                    {kind.no}
                  </Button>
                  <Button disabled={pending} onClick={() => approve(item)}>
                    <Check />
                    Approve
                  </Button>
                </div>
              )}
            </Card>
          );
        })}
      </main>

      {confirming && (
        <ConfirmDecisionDialog
          open
          onOpenChange={(open) => !open && setConfirming(null)}
          decision="approve"
          code={nameOf(confirming)}
          description={`${confirming.title}${confirming.site ? ` · ${confirming.site.name}` : ""}`}
          consequence={`It commits ${formatMoney(confirming.amount ?? 0)}.`}
          pending={pending}
          onConfirm={() => decide(confirming, true)}
        />
      )}
      <ReasonDialog
        item={reasoning}
        pending={pending}
        onClose={() => setReasoning(null)}
        onSend={(reason) => reasoning && decide(reasoning, false, reason)}
      />
    </>
  );
}

function ReasonDialog({
  item,
  pending,
  onClose,
  onSend,
}: {
  item: ApprovalItem | null;
  pending: boolean;
  onClose: () => void;
  onSend: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(item);
  if (item && item.id !== shown?.id) {
    setShown(item);
    setReason("");
    setError(null);
  }
  const verb = shown ? KIND[shown.kind].no : "";
  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {verb}: {shown && nameOf(shown)}
          </DialogTitle>
          <DialogDescription>
            {shown?.title}. It goes back to {shown?.from}
            {shown && ` (submitted ${formatDate(shown.submittedAt, "short")})`}.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="Why" required error={error ?? undefined}>
            <Textarea
              value={reason}
              maxLength={200}
              onChange={(event) => {
                setReason(event.target.value);
                setError(null);
              }}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={pending}>Cancel</Button>
          </DialogClose>
          <Button
            variant="primary"
            loading={pending}
            onClick={() =>
              reason.trim() ? onSend(reason.trim()) : setError("Say why, so they can put it right.")
            }
          >
            {verb}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
