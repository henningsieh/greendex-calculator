import { expect, it } from "vitest";

import { invitationStatus } from "./invitation-status";

it.each([
  { enabled: true, consumedAt: null, expired: false, status: "open" },
  { enabled: true, consumedAt: null, expired: true, status: "expired" },
  { enabled: true, consumedAt: new Date(), expired: true, status: "used" },
  { enabled: false, consumedAt: new Date(), expired: true, status: "closed" },
])("reports $status using the Project invitation precedence", (item) => {
  expect(invitationStatus(item)).toBe(item.status);
});
