import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { SupplierStatus } from "@/lib/api/types";
import { formatPercent } from "@/lib/format";

export const SUPPLIER_STATUS: Record<SupplierStatus, { label: string; tone: BadgeTone }> = {
  approved: { label: "Approved", tone: "success" },
  under_review: { label: "Under review", tone: "warning" },
  blocked: { label: "Blocked", tone: "danger" },
};

export function SupplierStatusBadge({ status }: { status: SupplierStatus }) {
  return <Badge tone={SUPPLIER_STATUS[status].tone}>{SUPPLIER_STATUS[status].label}</Badge>;
}

/** "94%", or "No history" for a supplier that hasn't delivered yet. */
export const formatOnTime = (rate: number | null) =>
  rate === null ? "No history" : formatPercent(rate);
