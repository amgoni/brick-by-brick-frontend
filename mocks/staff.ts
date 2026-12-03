import type { StaffMember, Workplace } from "@/lib/api/types";
import type { Db, PersonRecord } from "./seed";

/* How the server presents people. */

export const HEAD_OFFICE: Workplace = { kind: "office", id: "off_hq", name: "Head office" };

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

export function toStaffMember(person: PersonRecord): StaffMember {
  return {
    id: person.id,
    name: person.name,
    role: person.role,
    phone: person.phone,
    employment: person.employment,
    workplace: person.workplace,
  };
}
