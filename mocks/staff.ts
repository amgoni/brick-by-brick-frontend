import type {
  AttendanceToday,
  ClockIn,
  PresenceToday,
  StaffMember,
  Timesheet,
  Workplace,
} from "@/lib/api/types";
import type { Db, PersonRecord, TimesheetRecord } from "./seed";
import { lagosDay } from "./time";

/*
 * How the server presents people, attendance and timesheets. Presence and
 * lateness are worked out from today's clock-ins and leave, never stored.
 */

export const HEAD_OFFICE: Workplace = { kind: "office", id: "off_hq", name: "Head office" };

/** When work starts, Lagos time: on site (and at the yard), and at head office. */
export const SITE_START = "07:30";
const OFFICE_START = "08:30";

/** Overtime is paid at this times the hourly rate. */
export const OVERTIME_RATE = 1.5;

/**
 * The places someone can be based: head office, the yard, and every project
 * that isn't finished.
 */
export function workplaces(db: Db): Workplace[] {
  return [
    HEAD_OFFICE,
    ...db.locations
      .filter((location) => location.kind === "yard")
      .map((location) => ({ kind: "store" as const, id: location.id, name: location.name })),
    ...db.projects
      .filter((project) => project.status !== "completed")
      .map((project) => ({ kind: "project" as const, id: project.id, name: project.name })),
  ];
}

function leaveToday(db: Db, personId: string, today: string) {
  return db.leave.find(
    (entry) => entry.personId === personId && entry.from <= today && entry.to >= today,
  );
}

function presence(db: Db, person: PersonRecord, now: Date): PresenceToday {
  const today = lagosDay(now);
  if (leaveToday(db, person.id, today)) return "on_leave";
  const clockIn = db.clockIns.find((entry) => entry.personId === person.id);
  if (!clockIn) return "absent";
  return clockIn.workplace.kind === "office" ? "office" : "on_site";
}

export function toStaffMember(db: Db, person: PersonRecord, now: Date): StaffMember {
  return {
    id: person.id,
    name: person.name,
    role: person.role,
    phone: person.phone,
    employment: person.employment,
    workplace: person.workplace,
    today: presence(db, person, now),
  };
}

/** Minutes after the start of the day, Lagos time; 0 or less is on time. */
function minutesAfterStart(at: string, workplace: Workplace, today: string): number {
  const start = workplace.kind === "office" ? OFFICE_START : SITE_START;
  return Math.round((Date.parse(at) - Date.parse(`${today}T${start}:00+01:00`)) / 60_000);
}

export function attendanceToday(db: Db, now: Date): AttendanceToday {
  const today = lagosDay(now);

  const clockedIn: ClockIn[] = [...db.clockIns]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((entry) => {
      const late = minutesAfterStart(entry.at, entry.workplace, today);
      return {
        id: entry.id,
        name: entry.name,
        headcount: entry.headcount,
        workplace: entry.workplace,
        at: entry.at,
        method: entry.method,
        status: late > 0 ? "late" : "on_time",
        minutesLate: late > 0 ? late : null,
        leave: null,
      };
    });

  // Everyone who hasn't clocked in: on leave, or absent.
  const missing = db.people.filter(
    (person) => !db.clockIns.some((entry) => entry.personId === person.id),
  );
  const notIn: ClockIn[] = missing
    .map((person): ClockIn => {
      const leave = leaveToday(db, person.id, today);
      return {
        id: `${leave ? "lv" : "abs"}_${person.id}`,
        name: person.name,
        headcount: 1,
        workplace: person.workplace,
        at: null,
        method: null,
        status: leave ? "on_leave" : "absent",
        minutesLate: null,
        leave: leave ? { kind: leave.kind, until: leave.to } : null,
      };
    })
    // Absences before leave: they're the ones to chase.
    .sort((a, b) => Number(a.status === "on_leave") - Number(b.status === "on_leave"));

  const sites = db.projects
    .filter((project) => project.status === "active" && project.crew)
    .map((project) => ({
      project: { id: project.id, name: project.name },
      onSite: db.clockIns
        .filter((entry) => entry.workplace.id === project.id)
        .reduce((sum, entry) => sum + entry.headcount, 0),
      rostered: project.crew!.rostered,
    }));

  return { date: today, siteStart: SITE_START, sites, log: [...clockedIn, ...notIn] };
}

export function toTimesheet(record: TimesheetRecord): Timesheet {
  const hours = record.regularHours + record.overtimeHours * OVERTIME_RATE;
  return { ...record, labourCost: Math.round(record.hourlyRate * hours * 100) / 100 };
}
