import { Badge, type BadgeTone } from "@/components/ui/badge";
import type {
  AttendanceStatus,
  Certification,
  ClockIn,
  ClockInMethod,
  EmploymentType,
  LeaveKind,
  PresenceToday,
  TimesheetStatus,
} from "@/lib/api/types";
import { daysBetween, formatCount, formatDate } from "@/lib/format";

/** Staff's vocabulary: employment, where people are today, clock-ins, timesheets, certificates. */

export const EMPLOYMENT: Record<EmploymentType, string> = {
  staff: "Staff",
  contract: "Contract",
  casual: "Casual",
};

export const PRESENCE: Record<PresenceToday, { label: string; tone: BadgeTone }> = {
  on_site: { label: "On site", tone: "success" },
  office: { label: "Office", tone: "info" },
  on_leave: { label: "On leave", tone: "neutral" },
  absent: { label: "Absent", tone: "danger" },
};

export function PresenceBadge({ presence }: { presence: PresenceToday }) {
  return <Badge tone={PRESENCE[presence].tone}>{PRESENCE[presence].label}</Badge>;
}

const ATTENDANCE: Record<AttendanceStatus, BadgeTone> = {
  on_time: "success",
  late: "warning",
  absent: "danger",
  on_leave: "neutral",
};

/** "On time", "16 min late", "Absent", "On leave". */
export function AttendanceBadge({ entry }: { entry: ClockIn }) {
  const label =
    entry.status === "late"
      ? `${entry.minutesLate ?? 0} min late`
      : { on_time: "On time", absent: "Absent", on_leave: "On leave" }[entry.status];
  return <Badge tone={ATTENDANCE[entry.status]}>{label}</Badge>;
}

const METHOD: Record<ClockInMethod, string> = {
  app: "Field app · in geofence",
  gate_qr: "Gate QR scan",
  supervisor: "Supervisor entry",
};

const LEAVE: Record<LeaveKind, string> = {
  annual: "Annual leave",
  sick: "Sick leave",
  compassionate: "Compassionate leave",
};

/** How they clocked in, or why there's no clock-in. */
export function clockInMethod(entry: ClockIn): string {
  if (entry.method) return METHOD[entry.method];
  if (entry.leave) return `${LEAVE[entry.leave.kind]} to ${formatDate(entry.leave.until, "short")}`;
  return "No clock-in";
}

export const TIMESHEET_STATUS: Record<TimesheetStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: "Waiting", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  queried: { label: "Queried", tone: "warning" },
};

/** Within this many days of expiring, a certificate needs renewing (and a reminder). */
export const RENEWAL_WINDOW_DAYS = 30;

/** Where a certificate stands today. Reads the clock. */
export function certificationState(
  certification: Certification,
  now: Date,
): { label: string; tone: BadgeTone; attention: boolean } {
  if (!certification.expiresOn) return { label: "Valid", tone: "success", attention: false };
  const daysLeft = daysBetween(now, certification.expiresOn);
  if (daysLeft < 0) return { label: "Expired", tone: "danger", attention: true };
  if (daysLeft === 0) return { label: "Expires today", tone: "danger", attention: true };
  if (daysLeft <= RENEWAL_WINDOW_DAYS) {
    return {
      label: `Expires in ${formatCount(daysLeft, "day")}`,
      tone: "warning",
      attention: true,
    };
  }
  return { label: "Valid", tone: "success", attention: false };
}
