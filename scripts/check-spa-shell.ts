#!/usr/bin/env node
/* Repository policy for the Cost Tracker SPA shell.
 *
 * The SPA tree builds its own components. `/components/ui` (shadcn) is on its
 * way out, so nothing reached from the shell may import it — directly, through
 * our own wrappers, or by any import form. The check therefore walks the
 * module graph and parses every specifier shape:
 *
 *   import … from "…"        import type … from "…"
 *   export … from "…"        await import("…")
 *   import "…"               (side effect)
 *
 * Both `@/…` and relative specifiers are resolved; `@/…` only resolves inside
 * the app, so a package import stays out of scope by design.
 *
 * Further rules: every destination in the registry has a page, and side-panel
 * pages stay server-rendered.
 *
 * Paths are walked, not globbed: the route folders contain `[locale]` and
 * `(spa)`, which glob would read as patterns.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const app = resolve(import.meta.dirname, "../apps/cost-tracker");
const sourceRoot = join(app, "src");
const spaRoot = "src/app/[locale]/(spa)";
const shellRoot = "src/features/shell";

/**
 * The SPA tree is built new on @ui-sdk/react. Everything under
 * `src/components` belongs to the pages being replaced and is deleted with
 * v0.2.0, so the shell may not import any of it — not shadcn, not the shared
 * wrappers, nothing. Rebuild what the shell needs inside its own feature.
 */
const FORBIDDEN_DIRECTORIES = [join(sourceRoot, "components")];
/** Literal specifiers that must fail even when the file is already gone. */
const FORBIDDEN_SPECIFIERS = ["@/components/"];

/** Packages that exist in this repo only to support shadcn components. */
const FORBIDDEN_PACKAGES = [
  "class-variance-authority",
  "cmdk",
  "react-day-picker",
  "@radix-ui/",
  "vaul",
  "sonner",
  "input-otp",
  "react-resizable-panels",
];

const RESOLVE_SUFFIXES = [".ts", ".tsx", ".js", ".jsx"];
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;

function walk(directory: string, suffixes: readonly string[]): string[] {
  const entries: string[] = [];

  function visit(current: string): void {
    for (const entry of readdirSync(join(app, current), {
      withFileTypes: true,
    })) {
      const next = `${current}/${entry.name}`;
      if (entry.isDirectory()) {
        visit(next);
        continue;
      }
      if (suffixes.some((suffix) => entry.name.endsWith(suffix)))
        entries.push(next);
    }
  }

  visit(directory);
  return entries.sort((left, right) => left.localeCompare(right));
}

function specifiersIn(file: string): string[] {
  if (!existsSync(file)) return [];
  return [...readFileSync(file, "utf8").matchAll(SPECIFIER)].map(
    (match) => match[1] ?? "",
  );
}

/** Resolve app-local specifiers; a package specifier has no repository file. */
function resolveSpecifier(
  specifier: string,
  fromFile: string,
): string | undefined {
  const base = specifier.startsWith("@/")
    ? join(sourceRoot, specifier.slice(2))
    : specifier.startsWith(".")
      ? resolve(dirname(fromFile), specifier)
      : undefined;
  if (!base) return undefined;

  const candidates = [
    ...RESOLVE_SUFFIXES.map((suffix) => `${base}${suffix}`),
    ...RESOLVE_SUFFIXES.map((suffix) => join(base, `index${suffix}`)),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? base;
}

function isForbidden(resolved: string): boolean {
  return FORBIDDEN_DIRECTORIES.some(
    (directory) => resolved === directory || resolved.startsWith(`${directory}/`),
  );
}

const roots = [
  ...walk(shellRoot, [".ts", ".tsx"]),
  ...walk(spaRoot, [".ts", ".tsx"]),
].map((file) => join(app, file));
const appSources = walk(`${spaRoot}/app`, [".ts", ".tsx"]);

const failures: string[] = [];
const visited = new Set<string>();
const reported = new Set<string>();

/**
 * Known couplings while the SPA tree is rebuilt. Every entry is a component
 * still to be replaced by an @ui-sdk/react one; the file shrinks with each
 * rebuild and may never grow. Reachable entries that are not listed fail.
 */
const baseline = new Set(
  readFileSync(join(import.meta.dirname, "spa-shell-baseline.txt"), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#")),
);
const known: string[] = [];

function visit(file: string, root: string): void {
  if (visited.has(file)) return;
  visited.add(file);

  for (const specifier of specifiersIn(file)) {
    const literalHit = FORBIDDEN_SPECIFIERS.some(
      (forbidden) =>
        specifier === forbidden.slice(0, -1) || specifier.startsWith(forbidden),
    );
    const resolved = resolveSpecifier(specifier, file);

    if (literalHit || (resolved !== undefined && isForbidden(resolved))) {
      const key = `${relative(app, file).split("\\").join("/")}|${specifier}`;
      if (reported.has(key)) continue;
      reported.add(key);
      const message = `${relative(app, file)} imports ${specifier}; reached from ${relative(app, root)}. The SPA tree builds its components on @ui-sdk/react and imports nothing from /components.`;
      (baseline.has(key) ? known : failures).push(message);
      continue;
    }
    const packageHit = FORBIDDEN_PACKAGES.find(
      (forbidden) =>
        specifier === forbidden ||
        specifier.startsWith(`${forbidden}/`) ||
        specifier.startsWith(`${forbidden}k`),
    );
    if (packageHit !== undefined) {
      const key = `${relative(app, file).split("\\").join("/")}|${specifier}`;
      if (reported.has(key)) continue;
      reported.add(key);
      const message = `${relative(app, file)} imports ${specifier}; reached from ${relative(app, root)}. That package only supports shadcn components.`;
      (baseline.has(key) ? known : failures).push(message);
      continue;
    }
    if (resolved !== undefined) visit(resolved, root);
  }
}

for (const root of roots) visit(root, root);

const registryFile = join(app, shellRoot, "destinations.ts");
const registry = readFileSync(registryFile, "utf8");
const hrefs = [...registry.matchAll(/href:\s*"([^"]+)"/g)].map(
  (match) => match[1] ?? "",
);
const dashboardPage = `${spaRoot}/app/page.tsx`;

for (const href of hrefs) {
  const routeFile =
    href === "/app"
      ? dashboardPage
      : `${spaRoot}/app${href.slice("/app".length)}/page.tsx`;
  if (!appSources.includes(routeFile))
    failures.push(
      `${shellRoot}/destinations.ts declares ${href} without ${routeFile}.`,
    );
}

const panelSources = appSources.filter(
  (file) => file.includes("/@panel/") && file.endsWith("/page.tsx"),
);
const CLIENT_DIRECTIVE = /^"use client";/m;
const CLIENT_FETCH = /\b(useQuery|useSuspenseQuery|useQueries)\s*\(/;

for (const file of panelSources) {
  const source = readFileSync(join(app, file), "utf8");
  if (CLIENT_DIRECTIVE.test(source))
    failures.push(
      `${file} is a client component; side-panel pages render on the server.`,
    );
  const hook = CLIENT_FETCH.exec(source);
  if (hook)
    failures.push(
      `${file} uses ${hook[1] ?? "a client query"}; side-panel content must arrive with the route.`,
    );
}

if (!appSources.includes(dashboardPage))
  failures.push(`${dashboardPage} is missing; the shell has nothing to wrap.`);

for (const entry of known)
  console.warn(`[spa-shell] known, still to rebuild: ${entry}`);

if (failures.length > 0) {
  console.error("[spa-shell] The Cost Tracker SPA shell policy is broken:");
  for (const failure of failures) console.error(`  - ${failure}`);
  console.error(
    `[spa-shell] ${hrefs.length} destinations, ${visited.size} modules reachable from the SPA tree, ${failures.length} new violation(s), ${known.length} known.`,
  );
  process.exit(1);
}

console.log(
  `[spa-shell] ${hrefs.length} destinations, ${visited.size} modules reachable, ${panelSources.length} side-panel page(s); ${known.length} known coupling(s) left to rebuild, no new ones.`,
);
