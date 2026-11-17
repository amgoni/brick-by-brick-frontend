import type { EmploymentType, Timesheet } from "@/lib/api/types";
import { me } from "../purchasing";
import {
  created,
  HttpError,
  invalid,
  isISODate,
  isRecord,
  optionalText,
  requiredText,
  type Router,
} from "../router";
import type { Db, PersonRecord, TimesheetRecord } from "../seed";
import { attendanceToday, toStaffMember, toTimesheet, workplaces } from "../staff";
import { lagosDay } from "../time";

const EMPLOYMENT = ["staff", "contract", "casual"] as const satisfies readonly EmploymentType[];

/** Within this many days of expiring, a certificate is due a reminder. */
const REMINDER_WINDOW_DAYS = 30;

function findTimesheet(db: Db, id: string | undefined): TimesheetRecord {
  const timesheet = db.timesheets.find((entry) => entry.id === id);
  if (!timesheet) throw new HttpError(404, "not_found", "There's no timesheet with that id.");
  return timesheet;
}

/** A decision is only for a timesheet that's waiting for one. */
function pending(timesheet: TimesheetRecord): TimesheetRecord {
  if (timesheet.status !== "pending") {
    throw new HttpError(
      409,
      "already_decided",
      `${timesheet.title} has already been ${timesheet.status}.`,
    );
  }
  return timesheet;
}

function decide(db: Db, timesheet: TimesheetRecord, now: Date, status: "approved" | "queried") {
  timesheet.status = status;
  timesheet.decidedBy = me(db);
  timesheet.decidedAt = now.toISOString();
}

export function registerStaffRoutes(router: Router) {
  // Tens of people, not thousands: the directory comes whole, by name.
  router.get("/staff", ({ db, now }) =>
    [...db.people]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((person) => toStaffMember(db, person, now)),
  );

  router.get("/workplaces", ({ db }) => workplaces(db));

  /*
   * A new person. The form checks the same first; the server checks again.
   * Two people can share a name, so a name isn't refused for being taken.
   */
  router.post("/staff", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the person as a JSON object.");
    const name = requiredText(body.name, "their name", 80);
    const role = requiredText(body.role, "their role", 60);
    if (!EMPLOYMENT.includes(body.employment as EmploymentType)) {
      invalid("Say whether they're staff, on contract or casual.");
    }
    const workplace =
      workplaces(db).find((entry) => entry.id === body.workplaceId) ??
      invalid("Choose where they're based.");
    const phone = optionalText(body.phone, "The phone number", 20);
    if (phone && !/^\+?[\d\s-]{7,20}$/.test(phone)) {
      invalid("Enter a phone number, like 0803 210 4471.");
    }

    const base = `per_${name
      .toLowerCase()
      .replace(/[^a-z]+/g, "")
      .slice(0, 16)}`;
    let id = base;
    for (let n = 2; db.people.some((entry) => entry.id === id); n += 1) id = `${base}${n}`;
    const person: PersonRecord = {
      id,
      name,
      role,
      phone,
      employment: body.employment as EmploymentType,
      workplace,
    };
    db.people.push(person);
    return created(toStaffMember(db, person, now), `/staff/${id}`);
  });

  router.get("/attendance/today", ({ db, now }) => attendanceToday(db, now));

  // Newest week first; within a week, as they came in.
  router.get("/timesheets", ({ db }) =>
    [...db.timesheets].sort((a, b) => b.weekOf.localeCompare(a.weekOf)).map(toTimesheet),
  );

  /*
   * Approving and querying are decisions, each from pending (409 otherwise).
   * Approving commits the labour cost to the site's budget, so the screen
   * confirms first; the server records who decided.
   */
  router.post("/timesheets/:id/approve", ({ db, params, now }) => {
    const timesheet = pending(findTimesheet(db, params.id));
    decide(db, timesheet, now, "approved");
    return toTimesheet(timesheet);
  });

  router.post("/timesheets/:id/query", ({ db, params, body, now }) => {
    const timesheet = pending(findTimesheet(db, params.id));
    if (!isRecord(body)) invalid("Send the query as a JSON object.");
    timesheet.query = requiredText(body.reason, "what's wrong with it", 200);
    decide(db, timesheet, now, "queried");
    return toTimesheet(timesheet);
  });

  router.post("/timesheets/approve-pending", ({ db, now }) => {
    const waiting = db.timesheets.filter((timesheet) => timesheet.status === "pending");
    if (waiting.length === 0) {
      throw new HttpError(409, "nothing_pending", "There are no timesheets waiting for approval.");
    }
    for (const timesheet of waiting) decide(db, timesheet, now, "approved");
    return waiting.map(toTimesheet) satisfies Timesheet[];
  });

  // Soonest to expire first (an expired one first of all); ones that don't expire last.
  router.get("/certifications", ({ db }) =>
    [...db.certifications].sort((a, b) => {
      if (a.expiresOn === b.expiresOn) return a.person.name.localeCompare(b.person.name);
      if (a.expiresOn === null) return 1;
      if (b.expiresOn === null) return -1;
      return a.expiresOn.localeCompare(b.expiresOn);
    }),
  );

  /*
   * Recording a certificate. One the person already holds under the same
   * name is renewed in place (200); a new one is added (201).
   */
  router.post("/certifications", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the certificate as a JSON object.");
    const holder =
      db.people.find((entry) => entry.id === body.personId) ?? invalid("Choose who holds it.");
    const name = requiredText(body.name, "the certificate's name", 80);
    let expiresOn = null;
    if (body.expiresOn !== undefined) {
      if (!isISODate(body.expiresOn) || body.expiresOn <= lagosDay(now)) {
        invalid("It has to expire after today. Leave the date out if it doesn't expire.");
      }
      expiresOn = body.expiresOn;
    }

    const held = db.certifications.find(
      (entry) => entry.person.id === holder.id && entry.name.toLowerCase() === name.toLowerCase(),
    );
    if (held) {
      held.expiresOn = expiresOn;
      held.remindedAt = null;
      return held;
    }
    db.sequences.certification += 1;
    const certification = {
      id: `crt_${db.sequences.certification}`,
      person: { id: holder.id, name: holder.name },
      name,
      expiresOn,
      remindedAt: null,
    };
    db.certifications.push(certification);
    return created(certification, `/certifications/${certification.id}`);
  });

  /*
   * Reminds everyone whose certificate has expired or expires within 30 days.
   * The mock records when; the backend will send the message (SMS or email).
   */
  router.post("/certifications/reminders", ({ db, now }) => {
    const until = lagosDay(now, REMINDER_WINDOW_DAYS);
    const due = db.certifications.filter((entry) => entry.expiresOn && entry.expiresOn <= until);
    if (due.length === 0) {
      throw new HttpError(409, "nothing_due", "No certificates are expired or due for renewal.");
    }
    for (const certification of due) certification.remindedAt = now.toISOString();
    return { certifications: due };
  });
}
