import type { z } from "zod";

import type { EditNameSchema } from "@/features/user-settings/validation-schemas";

export type EditNameValues = z.infer<typeof EditNameSchema>;

import type { settingsEditors } from "@/features/user-settings/settings-interaction";

export type SettingsEditor = (typeof settingsEditors)[number];
export type SettingsInteraction = {
  phase: "closed" | "open";
  editor: SettingsEditor;
};
export type SettingsEvent =
  | { type: "open"; editor: SettingsEditor }
  | { type: "select"; editor: SettingsEditor }
  | { type: "close" }
  | { type: "languageChange" }
  | { type: "reset" };
export type SettingsFacts = {
  dirty: boolean;
  pending: boolean;
  languagePending: boolean;
  discardConfirmed: boolean;
};
