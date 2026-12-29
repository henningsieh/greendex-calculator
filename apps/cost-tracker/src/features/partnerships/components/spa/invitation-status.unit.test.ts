import { expect, it } from "vitest";

import { invitationStatus } from "./invitation-status";

const consumedAt = new Date("2026-01-01T00:00:00Z");

it.each([
  { enabled: true, consumedAt: null, expired: false, status: "open" },
  { enabled: true, consumedAt: null, expired: true, status: "expired" },
  { enabled: true, consumedAt, expired: false, status: "used" },
  { enabled: true, consumedAt, expired: true, status: "used" },
  { enabled: false, consumedAt: null, expired: false, status: "closed" },
  { enabled: false, consumedAt: null, expired: true, status: "closed" },
  { enabled: false, consumedAt, expired: false, status: "closed" },
  { enabled: false, consumedAt, expired: true, status: "closed" },
])(
  "reports $status (enabled: $enabled, consumedAt: $consumedAt, expired: $expired)",
  ({ status, ...flags }) => {
    expect(invitationStatus(flags)).toBe(status);
  },
);
