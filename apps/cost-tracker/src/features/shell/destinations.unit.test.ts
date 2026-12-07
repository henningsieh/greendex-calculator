import { describe, expect, it } from "vitest";

import {
  activeDestination,
  destinations,
  resolveDestinations,
} from "@/features/shell/destinations";
import type { DestinationAvailability } from "@/features/shell/types";

const PARTNER_ONLY: DestinationAvailability = {
  dashboard: true,
  projects: true,
  claims: false,
  partners: false,
  organization: true,
};

const HOSTING: DestinationAvailability = {
  dashboard: true,
  projects: true,
  claims: true,
  partners: true,
  organization: true,
};

describe("shell destinations", () => {
  it("offers a Partner no Claim Review destination", () => {
    expect(resolveDestinations(PARTNER_ONLY).map((entry) => entry.id)).toEqual([
      "dashboard",
      "projects",
      "organization",
    ]);
  });

  it("offers the Hosting side its Claim Review destination", () => {
    expect(resolveDestinations(HOSTING).map((entry) => entry.id)).toContain(
      "claims",
    );
  });

  it("keeps the declared order whatever the caller may open", () => {
    const ids = resolveDestinations(HOSTING).map((entry) => entry.id);
    expect(ids).toEqual(
      destinations.filter((entry) => HOSTING[entry.id]).map((entry) => entry.id),
    );
  });

  it("marks the destination of a nested record as active", () => {
    expect(activeDestination("/app/projects/abc", destinations)?.id).toBe(
      "projects",
    );
    expect(activeDestination("/app", destinations)?.id).toBe("dashboard");
  });
});
