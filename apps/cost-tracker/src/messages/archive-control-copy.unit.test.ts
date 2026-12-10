// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { LANGUAGE_CODES } from "@greendex/config/languages";
import { describe, expect, it } from "vitest";

/**
 * Executable form of the archive/reopen copy rules in
 * apps/cost-tracker/docs/domain-behavior.md ("Archive presentation") and
 * PRODUCT.md ("Copy robustness"):
 *
 * - Cost Tracker user-facing archive/reopen text never mentions Calculator.
 * - Action and confirmation copy stays fixed; payload data belongs in the
 *   surrounding surface, never inside a control label.
 */
const messagesRoot = fileURLToPath(new URL("./", import.meta.url));

const controlCopyKeys = (workspace: Record<string, unknown>): string[] =>
  Object.entries(workspace)
    .filter(
      ([key, value]) =>
        typeof value === "string" &&
        (key.startsWith("archive") || key.startsWith("reopen")),
    )
    .map(([key]) => key);

describe("Cost Tracker archive and reopen copy", () => {
  it.each(LANGUAGE_CODES)(
    "keeps %s archive/reopen controls fixed and free of app names",
    (locale) => {
      const catalogue = JSON.parse(
        readFileSync(`${messagesRoot}${locale}/projects.json`, "utf8"),
      ) as { projects?: { workspace?: Record<string, unknown> } };
      const workspace = catalogue.projects?.workspace ?? {};
      const keys = controlCopyKeys(workspace);
      expect(keys.length).toBeGreaterThan(0);

      for (const key of keys) {
        const value = workspace[key];
        if (typeof value !== "string") continue;
        expect(value, `${locale}/projects.json workspace.${key}`).not.toMatch(
          /Calculator/u,
        );
        expect(
          value,
          `${locale}/projects.json workspace.${key} must not interpolate payload data`,
        ).not.toMatch(/\{[^}]+\}/u);
      }
    },
  );
});
