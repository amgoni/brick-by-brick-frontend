import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  AttendanceToday,
  Certification,
  CertificationInput,
  RemindersSent,
  StaffInput,
  StaffMember,
  Timesheet,
  Workplace,
} from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

/** GET /staff: everyone, by name, with where they are today. */
export function listStaff(options?: Options) {
  return apiFetch<StaffMember[]>("/staff", options);
}

/** POST /staff → 201 with the person. */
export function addPerson(input: StaffInput) {
  return apiFetch<StaffMember>("/staff", { method: "POST", body: input });
}

/** GET /workplaces: head office, the yard, and every project that isn't finished. */
export function listWorkplaces(options?: Options) {
  return apiFetch<Workplace[]>("/workplaces", options);
}

/** GET /attendance/today: each site's headcount, and the clock-in log. */
export function getAttendanceToday(options?: Options) {
  return apiFetch<AttendanceToday>("/attendance/today", options);
}

/** GET /timesheets: newest week first. */
export function listTimesheets(options?: Options) {
  return apiFetch<Timesheet[]>("/timesheets", options);
}

/** POST /timesheets/:id/approve → the timesheet. 409 if it's already decided. */
export function approveTimesheet(id: string) {
  return apiFetch<Timesheet>(`/timesheets/${encodeURIComponent(id)}/approve`, { method: "POST" });
}

/** POST /timesheets/:id/query → the timesheet, queried with the reason. */
export function queryTimesheet(id: string, reason: string) {
  return apiFetch<Timesheet>(`/timesheets/${encodeURIComponent(id)}/query`, {
    method: "POST",
    body: { reason },
  });
}

/** POST /timesheets/approve-pending → the timesheets approved. 409 if none were waiting. */
export function approvePendingTimesheets() {
  return apiFetch<Timesheet[]>("/timesheets/approve-pending", { method: "POST" });
}

/** GET /certifications: soonest to expire first. */
export function listCertifications(options?: Options) {
  return apiFetch<Certification[]>("/certifications", options);
}

/** POST /certifications → the certificate: new (201), or renewed (200). */
export function recordCertification(input: CertificationInput) {
  return apiFetch<Certification>("/certifications", { method: "POST", body: input });
}

/** POST /certifications/reminders → the certificates whose holders were reminded. */
export function sendCertificationReminders() {
  return apiFetch<RemindersSent>("/certifications/reminders", { method: "POST" });
}
