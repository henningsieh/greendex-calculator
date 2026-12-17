import { describe, expect, it } from "vitest";

import {
  evaluateSettingsInteraction as evaluate,
  initialSettingsInteraction,
  settingsActionAvailable,
} from "@/features/user-settings/settings-interaction";

const ready = {
  dirty: false,
  pending: false,
  languagePending: false,
  discardConfirmed: false,
};
const name = { phase: "open", editor: "name" } as const;

describe("Settings interaction", () => {
  it("opens, switches, closes retaining the tab and resets the visit", () => {
    expect(
      evaluate(
        initialSettingsInteraction,
        { type: "open", editor: "name" },
        ready,
      ),
    ).toEqual({ kind: "transition", state: name });
    const appearance = { phase: "open", editor: "appearance" } as const;
    expect(
      evaluate(name, { type: "select", editor: "appearance" }, ready),
    ).toEqual({ kind: "transition", state: appearance });
    expect(evaluate(appearance, { type: "close" }, ready)).toEqual({
      kind: "transition",
      state: { phase: "closed", editor: "appearance" },
    });
    expect(
      evaluate(appearance, { type: "reset" }, { ...ready, pending: true }),
    ).toEqual({ kind: "transition", state: initialSettingsInteraction });
  });
  it("refuses invalid, pending, language and unconfirmed dirty events", () => {
    expect(
      evaluate(initialSettingsInteraction, { type: "close" }, ready),
    ).toEqual({ kind: "refused", reason: "invalidEvent" });
    for (const event of [
      { type: "close" },
      { type: "languageChange" },
      { type: "select", editor: "language" },
    ] as const) {
      expect(evaluate(name, event, { ...ready, pending: true })).toEqual({
        kind: "refused",
        reason: "pending",
      });
      expect(evaluate(name, event, { ...ready, dirty: true })).toEqual({
        kind: "refused",
        reason: "dirty",
      });
      expect(
        settingsActionAvailable(name, event, { ...ready, dirty: true }),
      ).toBe(true);
      expect(
        evaluate(name, event, { ...ready, dirty: true, discardConfirmed: true })
          .kind,
      ).toBe("transition");
    }
    expect(
      evaluate(
        initialSettingsInteraction,
        { type: "open", editor: "name" },
        { ...ready, languagePending: true },
      ),
    ).toEqual({ kind: "refused", reason: "languagePending" });
    expect(
      settingsActionAvailable(
        name,
        { type: "close" },
        { ...ready, pending: true },
      ),
    ).toBe(false);
  });
});
