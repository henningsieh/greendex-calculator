// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative } from "node:path";

import { describe, expect, it } from "vitest";

import {
  getSafeErrorSituation,
  hasComposedCopy,
  SafeErrorDataSchema,
  situationCatalog,
} from "@/lib/orpc/error-contract";
import { getErrorStatus } from "@/lib/orpc/error-status";
import { createSituationErrors } from "@/lib/orpc/errors";

// Private invariant exceptions remain raw. Pin exact expressions, not entire
// files; the procedure boundary sanitizes exceptions raised by procedures.
const privateInvariantThrows: Record<string, string[]> = {
  "proxy.ts": [
    'new Error("Invalid denial renderer origin")',
    'new Error("Denial renderer failed")',
  ],
  "features/shell/components/notifications.tsx": [
    'new Error("Missing SPA notifications")',
  ],
  "features/shell/components/confirmation-provider.tsx": [
    'new Error("Missing SPA confirmation provider")',
  ],
  "features/shell/components/spa/account-identity.tsx": [
    'new Error("Missing SPA account identity")',
  ],
  "features/shell/components/spa/language-preference.tsx": [
    'new Error("Missing SPA language preference")',
  ],
  "features/participations/components/participant-coordination-frame.tsx": [
    'new Error("ParticipantCoordinationFrame is required")',
  ],
  "features/projects/procedures/list.ts": [
    'new Error("Expected at least one SQL condition.")',
    'new Error("Expected at least one SQL condition.")',
    'new Error("Invalid cursor sort values")',
  ],
  "features/partnerships/procedures/core.ts": [
    'new Error("Project Partnership insert returned no row")',
  ],
  "features/claims/reimbursement.ts": [
    'new Error("Invalid exact decimal")',
    'new Error("Unsupported decimal precision")',
    "new Error( `No frozen funding band for Participation ${journey.participantId}.`, )",
  ],
  "features/quotas/procedures/counters.ts": [
    'new Error("Quota principal lock unavailable after cleanup races")',
  ],
  "lib/orpc/orpc.ts": ['new Error("RPCLink is not allowed on the server side.")'],
  "components/ui/sidebar.tsx": [
    'new Error("useSidebar must be used within a SidebarProvider.")',
  ],
  "messages/merge.ts": ["new Error(`Duplicate message namespace: ${namespace}`)"],
  "lib/proof-storage.ts": ['new Error("Proof file has no body.")'],
  "lib/scalar-version.ts": ['new Error("Scalar package not found")'],
};
function directErrorSites(source: string) {
  const aliases = [...source.matchAll(/\bORPCError\s+as\s+(\w+)/g)].map(
    (match) => match[1],
  );
  const constructors = [
    "ORPCError",
    "Error",
    "TypeError",
    "RangeError",
    ...aliases,
  ].join("|");
  return [
    ...source.matchAll(
      new RegExp(
        `\\bnew\\s+(?:${constructors})\\s*\\([\\s\\S]*?\\)(?=\\s*[;,}])|\\.\\s*[A-Z][A-Z_]+\\s*\\(|\\[\\s*["'][A-Z][A-Z_]+["']\\s*\\]\\s*\\(|\\bthrow\\s+["'\\x60]`,
        "g",
      ),
    ),
  ].map((match) => match[0].replace(/\s+/g, " "));
}
function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory())
      return entry.name === "__tests__" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

describe("centralized error guardrails", () => {
  it("pins the complete situation matrix independently of factories", () => {
    expect(
      Object.fromEntries(
        Object.entries(situationCatalog).map(([name, situation]) => [
          name,
          { ...situation, status: getErrorStatus(situation.code) },
        ]),
      ),
    ).toMatchSnapshot();
  });
  it.each(Object.entries(situationCatalog))(
    "%s fixes code/status/message/reason and validates client metadata",
    (name, expected) => {
      const methods = createSituationErrors();
      const method = methods[name as keyof typeof methods];
      // Only the checklist refusals accept input: server-produced field issues
      // and the composed Project completion detail.
      const error =
        name === "submissionIncomplete"
          ? methods.submissionIncomplete([])
          : name === "projectCompletionBlocked"
            ? methods.projectCompletionBlocked([])
            : (method as () => ReturnType<typeof methods.badInput>)();
      expect(error).toMatchObject({
        code: expected.code,
        // A composed refusal declares the prefix its per-request detail follows.
        message: hasComposedCopy(expected)
          ? expect.stringContaining(expected.message)
          : expected.message,
        data: { reason: expected.reason },
      });
      expect(SafeErrorDataSchema.safeParse(error.data).success).toBe(true);
      expect(getSafeErrorSituation(error)).toEqual(expected);
      expect(
        getSafeErrorSituation({ ...error, code: "WRONG_CODE" }),
      ).toBeUndefined();
    },
  );
  it("has no free-form domain error construction outside the designated factory/native boundary", () => {
    const root = resolve(import.meta.dirname, "../..");
    const violations: Record<string, string[]> = {};
    const seenInvariants: Record<string, string[]> = {};
    for (const path of sourceFiles(root)) {
      const name = relative(root, path);
      // Better Auth's native role gate remains native (ADR-0012); it does not
      // produce the app's oRPC envelope. Only errors.ts owns oRPC constructors.
      if (
        name === "lib/orpc/errors.ts" ||
        name === "features/organizations/roles.ts"
      )
        continue;
      const sites = directErrorSites(readFileSync(path, "utf8"));
      if (privateInvariantThrows[name]) seenInvariants[name] = sites;
      else if (sites.length) violations[name] = sites;
    }
    expect(violations).toEqual({});
    expect(seenInvariants).toEqual(privateInvariantThrows);
  });
});
