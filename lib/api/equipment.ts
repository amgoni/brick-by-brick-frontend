import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  Equipment,
  EquipmentDetail,
  EquipmentInput,
  EquipmentLocationOption,
  MaintenanceInput,
  MoveEquipmentInput,
  ServiceInput,
  UsageInput,
} from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

const path = (id: string) => `/equipment/${encodeURIComponent(id)}`;

/** GET /equipment: the whole register, by code. */
export function listEquipment(options?: Options) {
  return apiFetch<Equipment[]>("/equipment", options);
}

/** GET /equipment/locations: the yard, and every project that isn't finished. */
export function listEquipmentLocations(options?: Options) {
  return apiFetch<EquipmentLocationOption[]>("/equipment/locations", options);
}

/** GET /equipment/:id: with its last 14 days of use and its maintenance log. */
export function getEquipment(id: string, options?: Options) {
  return apiFetch<EquipmentDetail>(path(id), options);
}

/** POST /equipment → 201 with the machine, given its code (EQ-015). */
export function createEquipment(input: EquipmentInput) {
  return apiFetch<EquipmentDetail>("/equipment", { method: "POST", body: input });
}

/** PUT /equipment/:id/next-service → the machine, with the service booked. */
export function scheduleService(id: string, input: ServiceInput) {
  return apiFetch<EquipmentDetail>(`${path(id)}/next-service`, { method: "PUT", body: input });
}

/** POST /equipment/:id/move → the machine where it's gone. 409 while it's off hire. */
export function moveEquipment(id: string, input: MoveEquipmentInput) {
  return apiFetch<EquipmentDetail>(`${path(id)}/move`, { method: "POST", body: input });
}

/** POST /equipment/:id/usage → the machine, with the day added to. */
export function logUsage(id: string, input: UsageInput) {
  return apiFetch<EquipmentDetail>(`${path(id)}/usage`, { method: "POST", body: input });
}

/** POST /equipment/:id/maintenance → 201 with the machine, its log and status moved on. */
export function logMaintenance(id: string, input: MaintenanceInput) {
  return apiFetch<EquipmentDetail>(`${path(id)}/maintenance`, { method: "POST", body: input });
}
