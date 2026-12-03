import type { EmploymentType } from "@/lib/api/types";

/** Staff's vocabulary. */

export const EMPLOYMENT: Record<EmploymentType, string> = {
  staff: "Staff",
  contract: "Contract",
  casual: "Casual",
};
