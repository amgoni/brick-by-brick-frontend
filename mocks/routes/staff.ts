import type { EmploymentType } from "@/lib/api/types";
import { created, invalid, isRecord, optionalText, requiredText, type Router } from "../router";
import type { PersonRecord } from "../seed";
import { toStaffMember, workplaces } from "../staff";

const EMPLOYMENT = ["staff", "contract", "casual"] as const satisfies readonly EmploymentType[];

export function registerStaffRoutes(router: Router) {
  // Tens of people, not thousands: the directory comes whole, by name.
  router.get("/staff", ({ db }) =>
    [...db.people].sort((a, b) => a.name.localeCompare(b.name)).map(toStaffMember),
  );

  router.get("/workplaces", ({ db }) => workplaces(db));

  /*
   * A new person. The form checks the same first; the server checks again.
   * Two people can share a name, so a name isn't refused for being taken.
   */
  router.post("/staff", ({ db, body }) => {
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
    return created(toStaffMember(person), `/staff/${id}`);
  });
}
