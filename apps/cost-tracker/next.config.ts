import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const testRunId = process.env.TEST_RUN_ID;
if (testRunId && !/^[a-f0-9]{32}$/.test(testRunId)) {
  throw new Error("Invalid managed test run identity.");
}

const nextConfig = {
  ...(process.env.MANAGED_WORKSPACE_ROOT
    ? { turbopack: { root: process.env.MANAGED_WORKSPACE_ROOT } }
    : {}),
  // #273: managed runs never share build output or rewrite the dev tsconfig.
  ...(testRunId
    ? {
        distDir: `.next/test-runs/${testRunId}`,
        typescript: { tsconfigPath: `.tsconfig-test-${testRunId}.json` },
      }
    : {}),
  agentRules: false,
  // The idle badge otherwise covers the account trigger at the foot of the rail.
  devIndicators: false,
  cacheComponents: true,
  // Prefetch shared static shells; private and URL-dependent data streams per request.
  partialPrefetching: true,
  reactCompiler: true,
  // Generated route types cover the localized tree; app/[locale] is the only
  // page root, so link targets are typed from Next's own route type.
  typedRoutes: true,
  experimental: {
    // One root AGENTS.md: never let `next dev`/`next build` write app-level
    // agent files (upgrade reminders).
    agentUpgrade: false,
    requestInsights: true,
    turbopackFileSystemCacheForBuild: true,
    turbopackFileSystemCacheForDev: true,
  },
} satisfies NextConfig;

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

export default withNextIntl(nextConfig);
