import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type { Session, Settings, SettingsInput } from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

export type SettingsSection = keyof SettingsInput;

/** GET /settings */
export function getSettings(options?: Options) {
  return apiFetch<Settings>("/settings", options);
}

/** PUT /settings/:section → every setting, with the section saved. Logged in the audit log. */
export function saveSettings<S extends SettingsSection>(section: S, input: SettingsInput[S]) {
  return apiFetch<Settings>(`/settings/${section}`, { method: "PUT", body: input });
}

/** GET /me/sessions: where you're signed in. */
export function listSessions(options?: Options) {
  return apiFetch<Session[]>("/me/sessions", options);
}

/** DELETE /me/sessions/:id → 204. 409 for this browser's own session. */
export function endSession(id: string) {
  return apiFetch<void>(`/me/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
}
