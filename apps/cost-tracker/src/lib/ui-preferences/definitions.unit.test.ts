import { describe, expect, it } from "vitest";

import {
  projectVisibilityPreference,
  panelSelectionPreference,
  sidebarPreference,
  shellPanelPreference,
} from "@/lib/ui-preferences/definitions";

describe("UI preference cookie definitions", () => {
  it("preserves the legacy sidebar values and defaults to open", () => {
    expect(sidebarPreference.parse("false")).toBe(false);
    expect(sidebarPreference.parse("true")).toBe(true);
    expect(sidebarPreference.parse(undefined)).toBe(true);
    expect(sidebarPreference.parse("invalid")).toBe(true);
  });

  it("keeps panel selections separate by workspace kind", () => {
    const project = panelSelectionPreference("project");
    const settings = panelSelectionPreference("settings");
    expect(project.name).not.toBe(settings.name);
    expect(project.parse(project.serialize("manage"))).toBe("manage");
    expect(project.parse(undefined)).toBeUndefined();
    expect(project.parse("invalid id")).toBeUndefined();
  });

  it("keeps workspace panel preferences distinct and preserves the Project cookie", () => {
    const projects = shellPanelPreference("projects");
    const claims = shellPanelPreference("claim-reviews");
    const partners = shellPanelPreference("partners");
    expect(projects.name).toBe("shell_panel");
    expect(new Set([projects.name, claims.name, partners.name]).size).toBe(3);
    const state = { open: true, width: 580, expanded: true };
    expect(claims.parse(claims.serialize(state))).toEqual(state);
    expect(partners.parse(undefined)).toEqual({
      open: false,
      width: 420,
      expanded: false,
    });
  });

  it("round trips only supported hidden columns", () => {
    const preference = projectVisibilityPreference("account");
    expect(preference.parse(preference.serialize({ location: false }))).toEqual({
      location: false,
    });
    expect(preference.parse(preference.serialize({ country: false }))).toEqual({
      country: false,
    });
    expect(preference.parse('[1,["unknown"]]')).toEqual({});
    expect(preference.parse('[2,["location"]]')).toEqual({});
    expect(preference.parse("{")).toEqual({});
    expect(preference.parse("x".repeat(257))).toEqual({});
    expect(preference.parse(undefined)).toEqual({});
  });
});
