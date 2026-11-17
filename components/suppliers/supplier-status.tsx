import { Badge, type BadgeTone } from "@/components/ui/badge";
import type {
  BillCheck,
  QuoteRequestStatus,
  SupplierBillStatus,
  SupplierDocument,
  SupplierDocumentKind,
  SupplierStatus,
} from "@/lib/api/types";
import { daysBetween, formatDate, formatMoney, formatNumber, formatPercent } from "@/lib/format";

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

/** The documents every supplier should have on file, in the order they're listed. */
export const DOCUMENT_KINDS: { kind: SupplierDocumentKind; label: string }[] = [
  { kind: "incorporation", label: "CAC certificate of incorporation" },
  { kind: "tax_clearance", label: "Tax clearance certificate" },
  { kind: "agreement", label: "Signed supplier agreement" },
];

/** Within this many days of expiring, a document is due for renewal. */
const RENEWAL_WINDOW_DAYS = 30;

/** Where a document stands today: on file, valid, due for renewal, expired or missing. Reads the clock. */
export function documentState(
  document: SupplierDocument | undefined,
  now: Date,
): { label: string; tone: BadgeTone } {
  if (!document) return { label: "Missing", tone: "warning" };
  if (!document.expiresOn) return { label: "On file", tone: "success" };
  const daysLeft = daysBetween(now, document.expiresOn);
  if (daysLeft < 0) return { label: `Expired ${formatDate(document.expiresOn)}`, tone: "danger" };
  if (daysLeft <= RENEWAL_WINDOW_DAYS) {
    return { label: `Renewal due ${formatDate(document.expiresOn, "short")}`, tone: "warning" };
  }
  return { label: `Valid to ${formatDate(document.expiresOn, "month")}`, tone: "success" };
}

export const QUOTE_REQUEST_STATUS: Record<QuoteRequestStatus, { label: string; tone: BadgeTone }> =
  {
    open: { label: "Taking quotes", tone: "info" },
    ready: { label: "Ready to award", tone: "warning" },
    awarded: { label: "Awarded", tone: "success" },
  };

export const BILL_STATUS: Record<SupplierBillStatus, { label: string; tone: BadgeTone }> = {
  to_approve: { label: "To approve", tone: "info" },
  on_hold: { label: "On hold", tone: "warning" },
  queried: { label: "Query sent", tone: "warning" },
  scheduled: { label: "Scheduled", tone: "info" },
  paid: { label: "Paid", tone: "success" },
};

const quantity = (value: number, unit: string) => `${formatNumber(value, { decimals: 2 })} ${unit}`;

/** The bill's check, in words: a badge and the line that explains it. */
export function describeCheck(check: BillCheck): { label: string; tone: BadgeTone; note: string } {
  switch (check.result) {
    case "matched":
      return { label: "Matched", tone: "success", note: "Order, delivery and bill agree" };
    case "quantity_differs":
      return {
        label: "Quantity differs",
        tone: "warning",
        note: `Billed ${quantity(check.billed, check.unit)}, ${quantity(check.received, check.unit)} received`,
      };
    case "price_differs":
      return {
        label: "Price differs",
        tone: "warning",
        note: `Billed ${formatMoney(check.billed)} a unit; the order says ${formatMoney(check.ordered)}`,
      };
    case "hire_days":
      return {
        label: "Matched",
        tone: "success",
        note: `${formatNumber(check.days)} days × ${formatMoney(check.dayRate)}, plus VAT`,
      };
    case "certified":
      return {
        label: "Certified",
        tone: "success",
        note: `${check.valuation} certified by ${check.certifiedBy.name}`,
      };
  }
}
