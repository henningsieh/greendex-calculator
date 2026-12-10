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
  // This repository keeps a single root AGENTS.md: Next.js must not write its
  // agent-rules block into this project directory.
  agentRules: false,
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  reactCompiler: true,
  devIndicators: {
    position: "top-right",
  },

  // allow image hosting from external domains
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/a/**",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        pathname: "/u/**",
      },
      {
        protocol: "https",
        hostname: "ik.imagekit.io",
        pathname: "/lrigu76hy/**",
      },
      {
        protocol: "https",
        hostname: "html.tailus.io",
        pathname: "/blocks/**",
      },
      {
        protocol: "https",
        hostname: "greendex.world",
        pathname: "/wp-content/**",
      },
    ],
  },

  experimental: {
    // One root AGENTS.md: never let `next dev`/`next build` write app-level
    // agent files (upgrade reminders).
    agentUpgrade: false,
    // Record App Router request spans for the Next.js devtools MCP server
    requestInsights: true,
    // Enable filesystem caching for `next dev`
    turbopackFileSystemCacheForDev: true,
    // Enable filesystem caching for `next build`
    turbopackFileSystemCacheForBuild: true,
    // Expose the instant-navigation testing API only in explicitly flagged
    // builds used by the `instant()` regression specs (never production).
    exposeTestingApiInProductionBuild: process.env.EXPOSE_TESTING_API === "1",
  },
} satisfies NextConfig;

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

export default withNextIntl(nextConfig);
