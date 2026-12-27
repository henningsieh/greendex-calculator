import { COMMON_ERROR_STATUSES } from "@orpc/server";

// Custom error codes belong here, never in individual error definitions.
export const ERROR_STATUS_MAP = { ...COMMON_ERROR_STATUSES };

export function getErrorStatus(code: string): number {
  if (!Object.prototype.hasOwnProperty.call(ERROR_STATUS_MAP, code)) {
    return 500;
  }

  const status = ERROR_STATUS_MAP[code as keyof typeof ERROR_STATUS_MAP];
  return typeof status === "number" ? status : 500;
}
