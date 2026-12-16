export const settingsEditors = ["name", "appearance", "language"] as const;

import type {
  SettingsInteraction,
  SettingsEvent,
  SettingsFacts,
} from "@/features/user-settings/types";

export const settingsTransitions = [
  { from: "closed", event: "open", to: "open", guard: "settingsAvailable" },
  { from: "open", event: "select", to: "open", guard: "settingsAvailable" },
  { from: "open", event: "close", to: "closed", guard: "settingsAvailable" },
  {
    from: "closed",
    event: "languageChange",
    to: "closed",
    guard: "settingsAvailable",
  },
  {
    from: "open",
    event: "languageChange",
    to: "open",
    guard: "settingsAvailable",
  },
  { from: "closed", event: "reset", to: "closed" },
  { from: "open", event: "reset", to: "closed" },
] as const satisfies readonly {
  from: SettingsInteraction["phase"];
  event: SettingsEvent["type"];
  to: SettingsInteraction["phase"];
  guard?: "settingsAvailable";
}[];

export const initialSettingsInteraction: SettingsInteraction = {
  phase: "closed",
  editor: "name",
};

export function evaluateSettingsInteraction(
  state: SettingsInteraction,
  event: SettingsEvent,
  facts: SettingsFacts,
):
  | { kind: "transition"; state: SettingsInteraction }
  | {
      kind: "refused";
      reason: "invalidEvent" | "pending" | "languagePending" | "dirty";
    } {
  const row = settingsTransitions.find(
    (item) => item.from === state.phase && item.event === event.type,
  );
  if (!row) return { kind: "refused", reason: "invalidEvent" };
  if (event.type === "reset")
    return { kind: "transition", state: initialSettingsInteraction };
  if (
    (event.type === "open" || event.type === "select") &&
    event.editor === "name" &&
    facts.languagePending
  )
    return { kind: "refused", reason: "languagePending" };
  const leavingName =
    state.phase === "open" &&
    state.editor === "name" &&
    (event.type === "close" ||
      event.type === "languageChange" ||
      (event.type === "select" && event.editor !== "name"));
  if (leavingName && facts.pending) return { kind: "refused", reason: "pending" };
  if (leavingName && facts.dirty && !facts.discardConfirmed)
    return { kind: "refused", reason: "dirty" };
  return {
    kind: "transition",
    state: {
      phase: row.to,
      editor:
        event.type === "open" || event.type === "select"
          ? event.editor
          : state.editor,
    },
  };
}

export function settingsActionAvailable(
  state: SettingsInteraction,
  event: SettingsEvent,
  facts: SettingsFacts,
): boolean {
  const result = evaluateSettingsInteraction(state, event, facts);
  return result.kind === "transition" || result.reason === "dirty";
}
