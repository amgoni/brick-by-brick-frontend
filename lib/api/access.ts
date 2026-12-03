import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type { AppUser, AuditEntry, InviteInput, Role } from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

/** GET /roles: each with how many users have it. */
export function listRoles(options?: Options) {
  return apiFetch<Role[]>("/roles", options);
}

/** GET /users: the company's first, then clients' users. */
export function listUsers(options?: Options) {
  return apiFetch<AppUser[]>("/users", options);
}

/** POST /users → 201 with the user, invited. 409 if the email already has an account. */
export function inviteUser(input: InviteInput) {
  return apiFetch<AppUser>("/users", { method: "POST", body: input });
}

/** PUT /users/:id/role → the user. 409 to take the last Super admin's role away. */
export function changeUserRole(id: string, roleId: string) {
  return apiFetch<AppUser>(`/users/${encodeURIComponent(id)}/role`, {
    method: "PUT",
    body: { roleId },
  });
}

/** GET /audit: newest first. */
export function listAudit(options?: Options) {
  return apiFetch<AuditEntry[]>("/audit", options);
}
