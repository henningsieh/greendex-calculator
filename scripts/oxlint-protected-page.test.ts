import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");

it("enforces protected page composition through the real Oxlint configuration", () => {
  const dir = mkdtempSync(join(tmpdir(), "protected-lint-"));
  const base = "apps/cost-tracker/src/features/projects/components";
  const frame =
    'import { ProtectedPageLayout as Page, ProtectedPageFrame as Frame } from "@/components/protected-page-layout";';
  const react = 'import React, { Suspense as Wait } from "react";';
  const section =
    'import { PageSection as Section } from "@/features/projects/components/page-section";';
  const cases: Record<string, [string, number]> = {
    [`${base}/header.tsx`]: [
      'import { ProtectedRouteHeader as Head } from "@/features/breadcrumbs/components/protected-route-header"; export const X = () => <Head />;',
      1,
    ],
    [`${base}/transition.tsx`]: [
      'import * as Transitions from "@/components/view-transition-boundaries"; export const X = () => <Transitions.RouteTransition />;',
      1,
    ],
    [`${base}/outer.tsx`]: [
      `${frame} ${react} export const X = () => <Wait fallback={null}><Page header={{ page: "projects" }} /></Wait>;`,
      1,
    ],
    [`${base}/outer-dom.tsx`]: [
      `${frame} export const X = () => <div><Page header={{ page: "projects" }} /></div>;`,
      1,
    ],
    [`${base}/page-section.tsx`]: [
      `${frame} export async function PageSection() { return <Provider><Page header={{ page: "projects" }} /></Provider>; } export const Detail = () => <span />;`,
      0,
    ],
    [`${base}/wrapped-project-page.tsx`]: [
      `${section} export const X = () => <div><Section /></div>;`,
      1,
    ],
    [`${base}/suspended-project-page.tsx`]: [
      `${section} ${react} export const X = () => <Wait fallback={null}><Section /></Wait>;`,
      1,
    ],
    [`${base}/unwrapped-project-page.tsx`]: [
      `${section} export const X = () => <Section />;`,
      0,
    ],
    [`${base}/wrapped-detail.tsx`]: [
      'import { Detail } from "./page-section"; export const X = () => <div><Detail /></div>;',
      0,
    ],
    [`${base}/framed-project-page.tsx`]: [
      `${frame} ${section} export const X = () => <Page header={{ rightButton: <div><Button /></div> }}><div><Section /></div></Page>;`,
      0,
    ],
    [`${base}/good-provider.tsx`]: [
      `${frame} const Provider = ({children}) => children; export const X = () => <Provider><Page header={{ page: "projects" }} /></Provider>;`,
      0,
    ],
    [`${base}/loading-dom.tsx`]: [
      `${frame} export const X = () => <div><Frame header={null} /></div>;`,
      0,
    ],
    [`${base}/header-wait.tsx`]: [
      `${frame} ${react} export const X = () => <Page header={{ rightButton: <React.Suspense fallback={null}><div /></React.Suspense> }} />;`,
      1,
    ],
    [`${base}/fake.tsx`]: [
      `${frame} import { ProtectedPageHeaderLoading as Fake } from "@/components/loading-skeletons"; export const X = () => <Frame header={<Fake />} />;`,
      1,
    ],
    [`${base}/fake-skeleton.tsx`]: [
      `${frame} import { Skeleton as Fake } from "@/components/ui/skeleton"; export const X = () => <Page header={{ title: <Fake /> }} />;`,
      1,
    ],
    [`${base}/good.tsx`]: [
      `${frame} ${react} export const X = () => <Page header={{ page: "projects" }} bodyFallback={<div />}><Wait fallback={null}><div /></Wait></Page>;`,
      0,
    ],
    [`${base}/loading.tsx`]: [
      `${frame} import { ProtectedPageHeaderLoading as Fake } from "@/components/loading-skeletons"; export const X = () => <Frame header={<Fake />} />;`,
      0,
    ],
    [`${base}/unrelated.tsx`]: [
      "const Suspense = ({ children }) => children; export const X = () => <Suspense><div /></Suspense>;",
      0,
    ],
    [`${base}/other-react.tsx`]: [
      `${frame} import { Suspense } from "preact"; export const X = () => <Suspense><Page header={{}} /></Suspense>;`,
      0,
    ],
    ["apps/cost-tracker/src/app/[locale]/(protected)/projects/page.tsx"]: [
      `${frame} ${react} export const X = () => <Wait fallback={null}><Page header={{}} /></Wait>;`,
      1,
    ],
    ["apps/cost-tracker/src/components/protected-layout.tsx"]: [
      'import { RouteTransition } from "@/components/view-transition-boundaries"; export const X = () => <RouteTransition />;',
      0,
    ],
    ["apps/cost-tracker/src/app/[locale]/(protected)/layout.tsx"]: [
      'import { RouteTransition } from "@/components/view-transition-boundaries"; export const X = () => <RouteTransition />;',
      0,
    ],
    ["apps/cost-tracker/src/app/[locale]/(protected)/access-denied/page.tsx"]: [
      'import { RouteTransition } from "@/components/view-transition-boundaries"; export const X = () => <RouteTransition />;',
      0,
    ],
  };
  try {
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
    symlinkSync(join(root, "scripts"), join(dir, "scripts"), "dir");
    const config = JSON.parse(readFileSync(join(root, ".oxlintrc.json"), "utf8"));
    config.options.typeAware = false;
    writeFileSync(join(dir, ".oxlintrc.json"), JSON.stringify(config));
    for (const [file, [source]] of Object.entries(cases)) {
      const path = join(dir, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, source);
    }
    const run = spawnSync(
      join(root, "node_modules/.bin/oxlint"),
      ["--format", "json", ...Object.keys(cases)],
      { cwd: dir, encoding: "utf8" },
    );
    expect(run.status).toBe(1);
    const output = JSON.parse(run.stdout);
    const diagnostics = output.diagnostics.filter((entry: { code?: string }) =>
      entry.code?.includes("protected-page-composition"),
    );
    for (const [file, [, expected]] of Object.entries(cases)) {
      expect(
        diagnostics.filter((entry: { filename: string }) =>
          entry.filename.endsWith(file),
        ),
        file,
      ).toHaveLength(expected);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("accepts migrated production page compositions", () => {
  const files = [
    "apps/cost-tracker/src/features/projects/components/projects-page.tsx",
    "apps/cost-tracker/src/features/claims/components/claim-review-page.tsx",
    "apps/cost-tracker/src/features/claims/components/claim-review-queue-page.tsx",
    "apps/cost-tracker/src/features/partnerships/components/partner-organizations-page.tsx",
    "apps/cost-tracker/src/features/organizations/components/organization-loading-states.tsx",
    "apps/cost-tracker/src/app/[locale]/(protected)/partnerships/[partnershipId]/page.tsx",
  ];
  const run = spawnSync(
    join(root, "node_modules/.bin/oxlint"),
    ["--format", "json", ...files],
    { cwd: root, encoding: "utf8" },
  );
  expect(run.status).toBe(0);
  expect(
    JSON.parse(run.stdout).diagnostics.filter((entry: { code?: string }) =>
      entry.code?.includes("protected-page-composition"),
    ),
  ).toEqual([]);
}, 30_000);
