import { describe, expect, it } from "vitest";

import {
  activeDestination,
  destinations,
  resolveDestinations,
} from "@/features/shell/destinations";
import type { DestinationAvailability } from "@/features/shell/types";

const PARTICIPANT: DestinationAvailability = {
  dashboard: false,
  projects: false,
  "claim-reviews": false,
  partners: false,
  organization: true,
};

const HOSTING: DestinationAvailability = {
  dashboard: true,
  projects: true,
  "claim-reviews": true,
  partners: true,
  organization: true,
};

describe("shell destinations", () => {
  it("offers a Participant only the Organization destination", () => {
    expect(resolveDestinations(PARTICIPANT).map((entry) => entry.id)).toEqual([
      "organization",
    ]);
  });

  it("offers staff the Claim Reviews destination", () => {
    expect(resolveDestinations(HOSTING).map((entry) => entry.id)).toContain(
      "claim-reviews",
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
    expect(activeDestination("/app/claim-reviews", destinations)?.id).toBe(
      "claim-reviews",
    );
    expect(activeDestination("/app/claims", destinations)).toBeUndefined();
  });
});
