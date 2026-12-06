import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const fixturePath =
  "apps/cost-tracker/src/features/organizations/validation-schemas.ts";

const imports = [
  'import { invitation, organization } from "@greendex/database/schema";',
  'import { createInsertSchema } from "drizzle-zod";',
  'import { z } from "zod";',
].join("\n");

const settings = `export const OrganizationSettingsInputSchema =
  OrganizationWriteFieldsSchema;`;

function derived(initializer: string, pick = "{ name: true, country: true }") {
  return `${imports}

${initializer}

export const OrganizationWriteFieldsSchema = organizationInsertSchema.pick(${pick});

${settings}
`;
}

const cases: Record<string, [string, number]> = {
  inline: [
    `${imports}

export const OrganizationWriteFieldsSchema = createInsertSchema(organization, {
  name: (schema) => schema.trim(),
}).pick({ name: true, country: true });

${settings}
`,
    0,
  ],
  hoisted: [
    derived(`const organizationInsertSchema = createInsertSchema(organization, {
  name: (schema) => schema.trim(),
});`),
    0,
  ],
  "wrong-origin": [
    derived(`const organizationInsertSchema = createInsertSchema(invitation, {
  name: (schema) => schema.trim(),
});`),
    1,
  ],
  substituted: [
    derived(`const organizationInsertSchema = z.object({
  name: z.string(),
  country: z.string(),
});`),
    1,
  ],
  override: [
    derived(`const organizationInsertSchema = createInsertSchema(organization, {
  name: (schema) => schema.trim(),
}).extend({ slug: z.string() });`),
    1,
  ],
  "let-binding": [
    derived(`let organizationInsertSchema = createInsertSchema(organization, {
  name: (schema) => schema.trim(),
});`),
    1,
  ],
  "missing-field": [
    derived(
      `const organizationInsertSchema = createInsertSchema(organization, {
  name: (schema) => schema.trim(),
});`,
      "{ name: true }",
    ),
    1,
  ],
};

it("keeps the Organization write schema bound to its canonical source", () => {
  const dir = mkdtempSync(join(tmpdir(), "organization-write-source-"));
  try {
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
    symlinkSync(join(root, "scripts"), join(dir, "scripts"), "dir");
    const config = JSON.parse(readFileSync(join(root, ".oxlintrc.json"), "utf8"));
    config.options.typeAware = false;
    writeFileSync(join(dir, ".oxlintrc.json"), JSON.stringify(config));
    const path = join(dir, fixturePath);
    mkdirSync(dirname(path), { recursive: true });
    for (const [name, [source, expected]] of Object.entries(cases)) {
      writeFileSync(path, source);
      const run = spawnSync(
        join(root, "node_modules/.bin/oxlint"),
        ["--format", "json", fixturePath],
        { cwd: dir, encoding: "utf8" },
      );
      const output = JSON.parse(run.stdout);
      const diagnostics = output.diagnostics.filter((entry: { code?: string }) =>
        entry.code?.includes("organization-write-source"),
      );
      expect(diagnostics, name).toHaveLength(expected);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);
