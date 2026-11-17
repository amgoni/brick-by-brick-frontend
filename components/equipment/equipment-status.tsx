import { Badge, type BadgeTone } from "@/components/ui/badge";
import type {
  Equipment,
  EquipmentDetail,
  EquipmentStatus,
  MaintenanceKind,
  MeterUnit,
} from "@/lib/api/types";
import { formatDate, formatMoney, formatNumber, formatRelativeDay } from "@/lib/format";
import { capitalize } from "@/lib/utils";

/** The register's vocabulary: statuses, ownership, rates, meters and when a service is due. */

export const EQUIPMENT_STATUS: Record<EquipmentStatus, { label: string; tone: BadgeTone }> = {
  in_use: { label: "In use", tone: "success" },
  available: { label: "Available", tone: "info" },
  maintenance: { label: "In maintenance", tone: "warning" },
  out_of_service: { label: "Out of service", tone: "danger" },
};

export function EquipmentStatusBadge({ status }: { status: EquipmentStatus }) {
  return <Badge tone={EQUIPMENT_STATUS[status].tone}>{EQUIPMENT_STATUS[status].label}</Badge>;
}

/** `label` in the form's choices; `short` in the log and messages. */
export const MAINTENANCE_KIND: Record<
  MaintenanceKind,
  { label: string; short: string; hint: string }
> = {
  service: { label: "Service or inspection", short: "Service", hint: "Routine work that was due." },
  repair: { label: "Repair", short: "Repair", hint: "Something fixed." },
  breakdown: {
    label: "Breakdown",
    short: "Breakdown",
    hint: "It's stopped working. Takes it off hire.",
  },
};

/** Text as a sentence: what someone typed may not end with a full stop. */
export const asSentence = (text: string) =>
  /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;

export const METER_UNIT: Record<MeterUnit, { label: string; short: string }> = {
  hours: { label: "Engine hours", short: "h" },
  km: { label: "Kilometres", short: "km" },
};

export const isOffHire = (status: EquipmentStatus) =>
  status === "maintenance" || status === "out_of_service";

/** "Hired · Skyline Lifting Ltd", or "Owned". */
export const formatOwnership = (item: Equipment) =>
  item.hiredFrom ? `Hired · ${item.hiredFrom.name}` : "Owned";

/** "₦385,000 / day", "₦38,000 / day (internal)" for an owned machine, or "—". */
export function formatDayRate(item: EquipmentDetail): string {
  if (item.dayRate === null) return "—";
  return `${formatMoney(item.dayRate)} / day${item.hiredFrom ? "" : " (internal)"}`;
}

/** "5,236 h", "18,940 km", or "No meter". */
export function formatMeter(meter: EquipmentDetail["meter"]): string {
  if (!meter) return "No meter";
  return `${formatNumber(meter.reading)} ${METER_UNIT[meter.unit].short}`;
}

/**
 * The register's Next service column: when it's due ("in 2 days" once it's
 * close), or, while it's off hire, when it's expected back. Reads the clock.
 */
export function nextServiceLabel(item: Equipment, now: Date): string {
  if (isOffHire(item.status)) {
    return item.repair?.backOn ? `Back ${formatDate(item.repair.backOn, "short")}` : "No date yet";
  }
  if (!item.nextService) return "None booked";
  if (item.serviceDue) return capitalize(formatRelativeDay(item.nextService.dueOn, now));
  return formatDate(item.nextService.dueOn, "short");
}
