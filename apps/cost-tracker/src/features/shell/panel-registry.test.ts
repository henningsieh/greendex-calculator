import { describe, expect, it } from "vitest";

import {
  resolvePanels,
  resolvePanelSelection,
} from "@/features/shell/panel-registry";

describe("workspace panel resolution", () => {
  it("offers project panels and no dashboard panels", () => {
    expect(resolvePanels("project").map((panel) => panel.id)).toEqual([
      "people",
      "manage",
    ]);
    expect(resolvePanels("project", undefined).map((panel) => panel.id)).toEqual([
      "people",
      "manage",
    ]);
    expect(
      resolvePanels("project", { relationship: "hosted" }).map(
        (panel) => panel.id,
      ),
    ).toEqual(["people", "manage"]);
    expect(
      resolvePanels("project", { relationship: "partner" }).map(
        (panel) => panel.id,
      ),
    ).toEqual(["people", "claim", "manage"]);
    expect(resolvePanels("dashboard")).toEqual([]);
    expect(resolvePanels("settings")).toEqual([]);
  });

  it("restores available choices and falls back for missing, stale or unavailable choices", () => {
    const panels = resolvePanels("project", { relationship: "partner" });
    expect(resolvePanelSelection(panels, "manage")).toBe("manage");
    expect(
      resolvePanelSelection(
        resolvePanels("project", { relationship: "hosted" }),
        "claim",
      ),
    ).toBe("people");
    expect(resolvePanelSelection(panels, undefined)).toBe("people");
    expect(resolvePanelSelection(panels, "stale")).toBe("people");
    expect(
      resolvePanelSelection(
        panels.filter((panel) => panel.id !== "manage"),
        "manage",
      ),
    ).toBe("people");
    expect(resolvePanelSelection([], "people")).toBeNull();
  });
});
