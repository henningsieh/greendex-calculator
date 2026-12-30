import { describe, expect, it } from "vitest";

import type { Project } from "@/features/participations/components/spa/workspace-data";
import {
  resolvePanels,
  resolvePanelSelection,
} from "@/features/shell/panel-registry";

const hosted = { relationship: "hosted" } as Project;
const partner = { relationship: "partner" } as Project;

describe("workspace panel resolution", () => {
  it("offers project panels and no dashboard panels", () => {
    expect(resolvePanels("project").map((panel) => panel.id)).toEqual([
      "people",
      "manage",
      "payout-accounts",
    ]);
    expect(resolvePanels("claim")).toEqual([
      {
        id: "review",
        scope: "claim",
        panelClassName: "space-y-4",
        labelKey: "review.title",
      },
    ]);
    expect(resolvePanels("dashboard")).toEqual([]);
    expect(resolvePanels("settings")).toEqual([]);
  });

  it("offers payout accounts only for a Partner Project", () => {
    expect(resolvePanels("project", hosted).map((panel) => panel.id)).toEqual([
      "people",
      "manage",
    ]);
    expect(resolvePanels("project", partner).map((panel) => panel.id)).toEqual([
      "people",
      "manage",
      "payout-accounts",
    ]);
  });

  it("restores available choices and falls back for missing, stale or unavailable choices", () => {
    const panels = resolvePanels("project", partner);
    expect(resolvePanelSelection(panels, "manage")).toBe("manage");
    expect(resolvePanelSelection(panels, "payout-accounts")).toBe(
      "payout-accounts",
    );
    expect(resolvePanelSelection(panels, undefined)).toBe("people");
    expect(resolvePanelSelection(panels, "stale")).toBe("people");
    expect(
      resolvePanelSelection(
        panels.filter((panel) => panel.id !== "manage"),
        "manage",
      ),
    ).toBe("people");
    expect(
      resolvePanelSelection(resolvePanels("project", hosted), "payout-accounts"),
    ).toBe("people");
    expect(resolvePanelSelection([], "people")).toBeNull();
    const claimPanels = resolvePanels("claim");
    expect(resolvePanelSelection(claimPanels, "review")).toBe("review");
    expect(resolvePanelSelection(claimPanels, "stale")).toBe("review");
  });
});
