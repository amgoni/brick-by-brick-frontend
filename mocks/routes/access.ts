import type {
  AppUser,
  AuditEntry,
  DataScope,
  PermissionAction,
  PermissionModule,
  Role,
} from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { me } from "../purchasing";
import {
  created,
  HttpError,
  invalid,
  isAmount,
  isRecord,
  requiredText,
  type Router,
} from "../router";
import type { Db, RoleRecord, UserRecord } from "../seed";

/*
 * Users & roles: who can sign in, what each role may do in each module, and
 * the audit log of every change. Nothing is enforced yet (sign-in is a
 * stand-in); this is the model the backend will check every request against.
 */

const ACTIONS: PermissionAction[] = ["view", "create", "edit", "approve", "delete", "export"];

export const MODULES: PermissionModule[] = [
  { key: "dashboard", label: "Dashboard", actions: ["view", "export"] },
  { key: "projects", label: "Projects & sites", actions: ACTIONS },
  { key: "site_reports", label: "Daily site reports", actions: ACTIONS },
  { key: "inventory", label: "Inventory & stock", actions: ACTIONS },
  { key: "purchase_orders", label: "Purchase orders", actions: ACTIONS },
  { key: "equipment", label: "Equipment", actions: ACTIONS },
  { key: "staff", label: "Staff records", actions: ACTIONS },
  { key: "timesheets", label: "Timesheets & attendance", actions: ACTIONS },
  { key: "invoices", label: "Invoices & payments", actions: ACTIONS },
  { key: "budgets", label: "Budgets & costs", actions: ACTIONS },
  { key: "properties", label: "Properties & sales", actions: ACTIONS },
  { key: "documents", label: "Documents", actions: ACTIONS },
  { key: "users", label: "Users & roles", actions: ["view", "create", "edit", "delete", "export"] },
];

const SCOPES = ["all", "assigned", "own"] as const satisfies readonly DataScope[];
const ACTION_LABEL: Record<PermissionAction, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  approve: "Approve",
  delete: "Delete",
  export: "Export",
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const naira = (amount: number) => formatMoney(amount);

function toRole(db: Db, role: RoleRecord): Role {
  return { ...role, users: db.users.filter((user) => user.roleId === role.id).length };
}

function findRole(db: Db, id: unknown): RoleRecord {
  const role = db.roles.find((entry) => entry.id === id);
  if (!role) throw new HttpError(404, "not_found", "There's no role with that id.");
  return role;
}

/** What a user's role lets them see: every site, theirs, or (for a client) their own project. */
function access(db: Db, user: UserRecord, role: RoleRecord): string {
  if (role.scope === "all") return "All sites";
  if (user.clientId) {
    const projects = db.projects.filter((project) => project.client?.id === user.clientId);
    return projects.length
      ? `${projects.map((project) => project.name).join(", ")} only`
      : "Their own records";
  }
  if (role.scope === "own") return "Their own records";
  const person = db.people.find((entry) => entry.id === user.personId);
  const sites = new Set<string>();
  for (const project of db.projects) {
    if (project.status !== "completed" && project.manager.id === user.personId)
      sites.add(project.name);
  }
  if (person) sites.add(person.workplace.name);
  return sites.size ? [...sites].join(", ") : "No sites yet";
}

function toUser(db: Db, user: UserRecord): AppUser {
  const role = db.roles.find((entry) => entry.id === user.roleId)!;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: { id: role.id, name: role.name },
    access: access(db, user, role),
    twoStep: user.twoStep,
    status: user.status,
    lastActiveAt: user.lastActiveAt,
    external: user.clientId !== null,
  };
}

function log(db: Db, now: Date, entry: Omit<AuditEntry, "id" | "at" | "actor">) {
  db.sequences.audit += 1;
  db.audit.unshift({
    id: `aud_${String(db.sequences.audit).padStart(4, "0")}`,
    at: now.toISOString(),
    actor: me(db).name,
    ...entry,
  });
}

/** "gave Storekeeper Create on Purchase orders; took Export on Inventory & stock" */
function describeChanges(role: RoleRecord, next: RoleRecord): string[] {
  const changes: string[] = [];
  for (const area of MODULES) {
    const before = new Set(role.permissions[area.key] ?? []);
    const after = new Set(next.permissions[area.key] ?? []);
    const gave = ACTIONS.filter((action) => after.has(action) && !before.has(action));
    const took = ACTIONS.filter((action) => before.has(action) && !after.has(action));
    if (gave.length)
      changes.push(
        `gave ${role.name} ${gave.map((a) => ACTION_LABEL[a]).join(", ")} on ${area.label}`,
      );
    if (took.length)
      changes.push(
        `took ${took.map((a) => ACTION_LABEL[a]).join(", ")} on ${area.label} from ${role.name}`,
      );
  }
  if (role.scope !== next.scope)
    changes.push(
      `set ${role.name} to see ${{ all: "all sites", assigned: "assigned sites only", own: "own records only" }[next.scope]}`,
    );
  if (role.approvalLimit !== next.approvalLimit && next.approvalLimit !== null) {
    changes.push(`set ${role.name} approval limit to ${naira(next.approvalLimit)}`);
  }
  return changes;
}

export function registerAccessRoutes(router: Router) {
  router.get("/roles/permissions", () => ({ modules: MODULES }));

  router.get("/roles", ({ db }) => db.roles.map((role) => toRole(db, role)));

  /*
   * Saving a role. The server checks each action is one the module has, and
   * logs a line per change; a system role can't be changed at all.
   */
  router.put("/roles/:id", ({ db, params, body, now }) => {
    const role = findRole(db, params.id);
    if (role.system)
      throw new HttpError(
        409,
        "system_role",
        `${role.name} is a system role and can't be changed.`,
      );
    if (!isRecord(body) || !isRecord(body.permissions))
      invalid("Send the role's scope and permissions.");
    if (!SCOPES.includes(body.scope as DataScope)) invalid("Choose what the role can see.");
    const permissions: Record<string, PermissionAction[]> = {};
    for (const area of MODULES) {
      const granted = body.permissions[area.key];
      if (granted === undefined) {
        permissions[area.key] = [];
        continue;
      }
      if (!Array.isArray(granted) || granted.some((action) => !area.actions.includes(action))) {
        invalid(`${area.label} doesn't have those actions.`);
      }
      // In a fixed order, so a role reads the same however it was ticked.
      permissions[area.key] = area.actions.filter((action) => granted.includes(action));
    }
    let approvalLimit = role.approvalLimit;
    if (role.approvalLimit !== null && body.approvalLimit !== undefined) {
      if (!isAmount(body.approvalLimit) || body.approvalLimit <= 0)
        invalid("Enter the approval limit in naira.");
      approvalLimit = Math.round(body.approvalLimit);
    }

    const next: RoleRecord = {
      ...role,
      scope: body.scope as DataScope,
      permissions,
      approvalLimit,
    };
    const changes = describeChanges(role, next);
    if (changes.length === 0) return toRole(db, role);
    const previousLimit = role.approvalLimit;
    Object.assign(role, next);
    for (const change of changes) {
      log(db, now, {
        action: change,
        detail:
          change.includes("approval limit") && previousLimit !== null
            ? `Previously ${naira(previousLimit)}`
            : `Applies to ${toRole(db, role).users} users on their next action`,
        kind: "role_change",
      });
    }
    return toRole(db, role);
  });

  router.post("/roles", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the role as a JSON object.");
    const name = requiredText(body.name, "the role's name", 40);
    if (db.roles.some((entry) => entry.name.toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, "already_exists", `There's already a role called ${name}.`);
    }
    const description = requiredText(body.description, "what the role is for", 120);
    const source = findRole(db, body.copyFromId);
    db.sequences.role += 1;
    const role: RoleRecord = {
      id: `rol_${db.sequences.role}`,
      name,
      description,
      system: false,
      scope: source.scope,
      approvalLimit: source.approvalLimit,
      permissions: structuredClone(source.permissions),
    };
    db.roles.push(role);
    log(db, now, {
      action: `made a role, ${name}`,
      detail: `Started from ${source.name}`,
      kind: "role_change",
    });
    return created(toRole(db, role), `/roles/${role.id}`);
  });

  // Who can sign in: the company's people first, by name, then clients' users.
  router.get("/users", ({ db }) =>
    [...db.users]
      .sort(
        (a, b) =>
          Number(a.clientId !== null) - Number(b.clientId !== null) || a.name.localeCompare(b.name),
      )
      .map((user) => toUser(db, user)),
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
      clientId: null,
      twoStep: false,
      status: "invited",
      lastActiveAt: null,
    };
    db.users.push(user);
    log(db, now, { action: `invited ${name} as ${role.name}`, detail: email, kind: "invite" });
    return created(toUser(db, user), `/users/${user.id}`);
  });

  router.put("/users/:id/role", ({ db, params, body, now }) => {
    const user = db.users.find((entry) => entry.id === params.id);
    if (!user) throw new HttpError(404, "not_found", "There's no user with that id.");
    if (!isRecord(body)) invalid("Send { roleId }.");
    const role = findRole(db, body.roleId);
    if (user.roleId === role.id) return toUser(db, user);
    const previous = findRole(db, user.roleId);
    if (previous.system && db.users.filter((entry) => entry.roleId === previous.id).length === 1) {
      throw new HttpError(
        409,
        "last_admin",
        `${user.name} is the last ${previous.name}; make someone else one first.`,
      );
    }
    user.roleId = role.id;
    log(db, now, {
      action: `made ${user.name} ${role.name}`,
      detail: `Previously ${previous.name}`,
      kind: "role_change",
    });
    return toUser(db, user);
  });

  router.get("/audit", ({ db }) => [...db.audit].sort((a, b) => b.at.localeCompare(a.at)));
}
