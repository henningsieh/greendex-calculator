#!/usr/bin/env node
/* Repository policy for the Cost Tracker SPA tree.
 *
 * The SPA is built new on @ui-sdk/react. Two properties must hold and both
 * break silently, so both are checked:
 *
 * 1. Nothing reached from the shell imports /components. The check follows the
 *    import graph and parses every specifier shape:
 *      import … from "…"      import type … from "…"      export … from "…"
 *      await import("…")      import "…" (side effect)
 *    Both `@/…` and relative specifiers are resolved.
 * 2. Only semantics are written as native markup. Every element a browser
 *    renders as a control — interactive, widget, media, whether or not it
 *    exists today — is forbidden, because its chrome and behaviour are not
 *    ours. Controls come from @ui-sdk/react.
 *
 * Further rules: every destination has a page, and side-panel pages render on
 * the server. Paths are walked, not globbed: the route folders contain
 * `[locale]` and `(spa)`, which glob reads as patterns.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const app = resolve(import.meta.dirname, "../apps/cost-tracker");
const sourceRoot = join(app, "src");
const spaRoot = "src/app/[locale]/(spa)";
const shellRoot = "src/features/shell";

const FORBIDDEN_DIRECTORIES = [join(sourceRoot, "components")];
const FORBIDDEN_SPECIFIERS = ["@/components/"];
const SEMANTIC_ELEMENTS = new Set([
  "abbr",
  "article",
  "aside",
  "blockquote",
  "br",
  "caption",
  "code",
  "dd",
  "div",
  "dl",
  "dt",
  "em",
  "figcaption",
  "figure",
  "footer",
  "form", // Native submission and constraints; the controls still come from ui-sdk.
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hr",
  "i",
  "img",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "small",
  "span",
  "strong",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "time",
  "tr",
  "ul",
]);
const SVG_ELEMENTS = new Set([
  "circle",
  "defs",
  "g",
  "line",
  "path",
  "polygon",
  "polyline",
  "rect",
  "svg",
  "text",
  "title",
]);

const RESOLVE_SUFFIXES = [".ts", ".tsx", ".js", ".jsx"];
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;
/**
 * A JSX tag, not a type argument: the `<` must not follow an identifier (that
 * would be `Foo<string>`) and must be followed by a tag boundary.
 */
const NATIVE_TAG = /(?<![\w$])<([a-z][a-z0-9-]*)(?=[\s/>])/g;
const CLIENT_DIRECTIVE = /^"use client";/m;
const CLIENT_FETCH = /\b(useQuery|useSuspenseQuery|useQueries)\s*\(/;
const LUCIDE_IMPORT = /from\s*"lucide-react"/;
const LUCIDE_NAMES = /import\s*\{([^}]*)\}\s*from\s*"lucide-react"/g;
/** The registry object itself: `entity: IconName`. */
const REGISTRY_OBJECT = /export const ENTITY_ICONS = \{([\s\S]*?)\} as const/;

/**
 * A page stays synchronous: its data work belongs in a child inside
 * `<Suspense>`, because on a client navigation only what lies below the shared
 * layout re-renders and the shell's boundary is above that scope.
 */
const ASYNC_DEFAULT_EXPORT = /export\s+default\s+async\s+function/;
/** Every asynchronous component ships the skeleton that replaces it. */
const ASYNC_COMPONENT_EXPORT = /export\s+(?:default\s+)?async\s+function\s+(\w+)/;
/** A client component that reads with a query hook loads asynchronously too. */
const QUERY_COMPONENT_EXPORT = /export\s+function\s+(\w+)|export\s+const\s+(\w+)/;
const QUERY_HOOK =
  /\b(useQuery|useSuspenseQuery|useInfiniteQuery|useQueries)\s*\(/;
/** A skeleton lives on its own, never beside the component it replaces. */
const SKELETON_FILE = /-skeleton\.tsx$/;
const SKELETON_EXPORT =
  /export\s+(?:default\s+)?(?:async\s+)?function\s+\w*Skeleton|export\s+const\s+\w*Skeleton/;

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

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

function relativeId(absolute: string): string {
  return relative(app, absolute).split("\\").join("/");
}

const roots = [
  ...walk(shellRoot, [".ts", ".tsx"]),
  ...walk(spaRoot, [".ts", ".tsx"]),
].map((file) => join(app, file));
const appSources = walk(`${spaRoot}/app`, [".ts", ".tsx"]);

const failures: string[] = [];
const visited = new Set<string>();
const reported = new Set<string>();

function visitImports(file: string, root: string): void {
  if (visited.has(file)) return;
  visited.add(file);
  if (!existsSync(file)) return;

  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(SPECIFIER)) {
    const specifier = match[1] ?? "";
    const id = `${relativeId(file)}|${specifier}`;
    if (reported.has(id)) continue;

    const literalHit = FORBIDDEN_SPECIFIERS.some(
      (forbidden) =>
        specifier === forbidden.slice(0, -1) || specifier.startsWith(forbidden),
    );
    const resolved = resolveSpecifier(specifier, file);
    const directoryHit = resolved !== undefined && isForbidden(resolved);
    if (literalHit || directoryHit) {
      reported.add(id);
      failures.push(
        `${relativeId(file)} imports ${specifier}; reached from ${relative(app, root)}. The SPA builds its components on @ui-sdk/react and imports nothing from /components.`,
      );
      continue;
    }

    if (resolved !== undefined) visitImports(resolved, root);
  }
}

for (const root of roots) visitImports(root, root);

/**
 * One registry owns the entity pictograms. A component that imports one of
 * those names straight from lucide would silently fork the entity's icon, so
 * the set is read from the registry itself rather than written down here.
 */
const registryPath = join(sourceRoot, "ui-sdk/entity-icon.tsx");
const registryObject =
  REGISTRY_OBJECT.exec(readFileSync(registryPath, "utf8"))?.[1] ?? "";
const entityIconNames = new Set(
  [...registryObject.matchAll(/\w+\s*:\s*([A-Z][A-Za-z0-9]*Icon)/g)].map(
    (match) => match[1] ?? "",
  ),
);

// Every reachable module counts, not only the shell's own files.
for (const absolute of [...visited]) {
  if (!existsSync(absolute)) continue;
  if (
    /\.(?:tsx?|css)$/.test(absolute) &&
    absolute !== join(sourceRoot, "ui-sdk/shell.css")
  ) {
    const source = readFileSync(absolute, "utf8");
    const override =
      /\bcursor-pointer\b|\bcursor\s*:\s*pointer\b|(?:^|[\s:"'])underline(?=[\s"'`])|text-decoration(?:-line)?\s*:\s*underline\b/m.exec(
        source,
      );
    if (override) {
      failures.push(
        `${relativeId(absolute)}:${lineOf(source, override.index)} overrides SPA interaction styling. Only ui-sdk/shell.css assigns navigation pointers; controls do not underline text.`,
      );
    }
  }
  if (!absolute.endsWith(".tsx")) continue;
  if (absolute === registryPath) continue;
  const source = readFileSync(absolute, "utf8");

  if (SKELETON_EXPORT.test(source) && !SKELETON_FILE.test(relativeId(absolute)))
    failures.push(
      `${relativeId(absolute)} exports a skeleton; a skeleton lives in its own <name>-skeleton.tsx file.`,
    );

  if (LUCIDE_IMPORT.test(source)) {
    for (const block of source.matchAll(LUCIDE_NAMES)) {
      for (const name of (block[1] ?? "").split(",").map((n) => n.trim())) {
        if (!entityIconNames.has(name)) continue;
        failures.push(
          `${relativeId(absolute)} imports ${name} from lucide directly; entity pictograms come from @/ui-sdk/entity-icon only.`,
        );
      }
    }
  }
  for (const match of source.matchAll(NATIVE_TAG)) {
    const name = match[1] ?? "";
    if (SEMANTIC_ELEMENTS.has(name) || SVG_ELEMENTS.has(name)) continue;
    failures.push(
      `${relativeId(absolute)}:${lineOf(source, match.index ?? 0)} renders a native <${name}>; the SPA writes semantics only. Every control comes from @ui-sdk/react.`,
    );
  }
}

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
const contextSources = appSources.filter(
  (file) => file.includes("/@context/") && file.endsWith("/page.tsx"),
);

for (const file of [...panelSources, ...contextSources]) {
  const source = readFileSync(join(app, file), "utf8");
  if (CLIENT_DIRECTIVE.test(source))
    failures.push(
      `${file} is a client component; shell slots render on the server.`,
    );
  const hook = CLIENT_FETCH.exec(source);
  if (hook)
    failures.push(
      `${file} uses ${hook[1] ?? "a client query"}; slot content must arrive with the route.`,
    );
}

if (!appSources.includes(dashboardPage))
  failures.push(`${dashboardPage} is missing; the shell has nothing to wrap.`);

for (const file of appSources) {
  if (!file.endsWith("/page.tsx")) continue;
  const source = readFileSync(join(app, file), "utf8");
  if (/import[^;]*\bSuspense\b[^;]*from\s*"react"/.test(source))
    failures.push(
      `${file} imports Suspense directly; use @/ui-sdk/async-region so every asynchronous region carries its error boundary.`,
    );
  if (ASYNC_DEFAULT_EXPORT.test(source))
    failures.push(
      `${file} exports an async page; keep the page synchronous and put the awaited work in a child inside <Suspense>, or a client navigation cannot commit the shell first.`,
    );
}

const featureComponents = walk("src/features", [".tsx"]).filter((file) =>
  file.includes("/components/spa/"),
);

for (const file of featureComponents) {
  const source = readFileSync(join(app, file), "utf8");
  const asyncExport = ASYNC_COMPONENT_EXPORT.exec(source);
  const queryExport = QUERY_HOOK.test(source)
    ? QUERY_COMPONENT_EXPORT.exec(source)
    : null;
  const name = asyncExport?.[1] ?? queryExport?.[1] ?? queryExport?.[2];
  if (!name) continue;
  // The skeleton is a sibling module: <name>-skeleton.tsx next to the component.
  const sibling = join(
    dirname(join(app, file)),
    `${
      file
        .split("/")
        .pop()
        ?.replace(/\.tsx$/, "") ?? ""
    }-skeleton.tsx`,
  );
  if (existsSync(sibling) && SKELETON_EXPORT.test(readFileSync(sibling, "utf8")))
    continue;
  failures.push(
    `${file} exports ${name} without a sibling skeleton module; add ${file.replace(/\.tsx$/, "")}-skeleton.tsx exporting ${name}ShapeSkeleton.`,
  );
}

if (failures.length > 0) {
  console.error("[spa-shell] The Cost Tracker SPA policy is broken:");
  for (const failure of failures) console.error(`  - ${failure}`);
  console.error(
    `[spa-shell] ${hrefs.length} destinations, ${visited.size} modules reachable, ${failures.length} violation(s).`,
  );
  process.exit(1);
}

console.log(
  `[spa-shell] ${hrefs.length} destinations, ${visited.size} modules reachable, ${panelSources.length} side-panel page(s); no /components imports, no native controls.`,
);
