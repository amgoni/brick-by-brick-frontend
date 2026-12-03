import type { AppUser, Role } from "@/lib/api/types";
import { created, HttpError, invalid, isRecord, requiredText, type Router } from "../router";
import type { Db, RoleRecord, UserRecord } from "../seed";
import { audit } from "./settings";

/*
 * Users & roles: who can sign in, the fixed roles they can have, and the
 * audit log of every change. Nothing is enforced yet (sign-in is a
 * stand-in); the roles' `can` lists are the rules the backend will check
 * each request against.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The role that can change anyone's role. There always has to be one. */
const ADMIN = "rol_admin";

function toRole(db: Db, role: RoleRecord): Role {
  return { ...role, users: db.users.filter((user) => user.roleId === role.id).length };
}

function findRole(db: Db, id: unknown): RoleRecord {
  return db.roles.find((entry) => entry.id === id) ?? invalid("Choose a role from the list.");
}

function toUser(db: Db, user: UserRecord): AppUser {
  const role = db.roles.find((entry) => entry.id === user.roleId)!;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: { id: role.id, name: role.name },
    twoStep: user.twoStep,
    status: user.status,
    lastActiveAt: user.lastActiveAt,
  };
}

export function registerAccessRoutes(router: Router) {
  router.get("/roles", ({ db }) => db.roles.map((role) => toRole(db, role)));

  // Who can sign in, by name.
  router.get("/users", ({ db }) =>
    [...db.users].sort((a, b) => a.name.localeCompare(b.name)).map((user) => toUser(db, user)),
  );

  /*
   * An invitation, by email: the account is "invited" until it's accepted.
   * The mock records it; the backend will send the email.
   */
  router.post("/users", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the invitation as a JSON object.");
    const name = requiredText(body.name, "their name", 80);
    const email = requiredText(body.email, "their email", 254).toLowerCase();
    if (!EMAIL.test(email)) invalid("Enter an email address, like name@company.com.");
    if (db.users.some((user) => user.email.toLowerCase() === email)) {
      throw new HttpError(409, "already_exists", `${email} already has an account.`);
    }
    const role = findRole(db, body.roleId);
    const person = db.people.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
    db.sequences.user += 1;
    const user: UserRecord = {
      id: `usr_${db.sequences.user}`,
      name,
      email,
      roleId: role.id,
      personId: person?.id ?? null,
      twoStep: false,
      status: "invited",
      lastActiveAt: null,
    };
    db.users.push(user);
    audit(db, now, `invited ${name} as ${role.name}`, email, "invite");
    return created(toUser(db, user), `/users/${user.id}`);
  });

  router.put("/users/:id/role", ({ db, params, body, now }) => {
    const user = db.users.find((entry) => entry.id === params.id);
    if (!user) throw new HttpError(404, "not_found", "There's no user with that id.");
    if (!isRecord(body)) invalid("Send { roleId }.");
    const role = findRole(db, body.roleId);
    if (user.roleId === role.id) return toUser(db, user);
    const previous = findRole(db, user.roleId);
    const admins = db.users.filter((entry) => entry.roleId === ADMIN && entry.status === "active");
    if (previous.id === ADMIN && admins.length === 1) {
      throw new HttpError(
        409,
        "last_admin",
        `${user.name} is the last Admin; make someone else one first.`,
      );
    }
    user.roleId = role.id;
    audit(
      db,
      now,
      `changed ${user.name}'s role to ${role.name}`,
      `Previously ${previous.name}`,
      "role_change",
    );
    return toUser(db, user);
  });

  router.get("/audit", ({ db }) => [...db.audit].sort((a, b) => b.at.localeCompare(a.at)));
}
