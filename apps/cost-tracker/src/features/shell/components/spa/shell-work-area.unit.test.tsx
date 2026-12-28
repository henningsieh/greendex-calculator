// @vitest-environment node

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useSelectedLayoutSegment: () => "projects",
  useParams: () => ({}),
}));
vi.mock("@greendex/i18n/client", () => ({
  useTranslations:
    () =>
    (
      key: keyof typeof messages | "panel.contextualAction",
      values?: { action: string; context: string },
    ) =>
      key === "panel.contextualAction"
        ? `${values?.action} — ${values?.context}`
        : messages[key],
}));

import { ShellWorkArea } from "@/features/shell/components/spa/shell-work-area";

const messages = {
  "panel.project": "fixture:project",
  "panel.projectClose": "fixture:project-close",
  "panel.projectExpand": "fixture:project-expand",
  "panel.projectOpen": "fixture:project-open",
  "panel.projectResize": "fixture:project-resize",
  "panel.projectRestore": "fixture:project-restore",
};

it("server-renders saved expanded panel metadata and width for Project controls", () => {
  const html = renderToStaticMarkup(
    <NuqsTestingAdapter>
      <ShellWorkArea
        workspaceTitle="fixture:workspace"
        availability={{
          projects: true,
          "claim-reviews": false,
          partners: false,
          organization: false,
        }}
        panelStates={{
          projects: { open: true, width: 620, expanded: true },
          "claim-reviews": { open: false, width: 420, expanded: false },
          partners: { open: false, width: 420, expanded: false },
          organization: { open: false, width: 420, expanded: false },
        }}
        context={<span />}
        panel={<span />}
      >
        <span />
      </ShellWorkArea>
    </NuqsTestingAdapter>,
  );

  expect(html).toContain('aria-label="fixture:project"');
  expect(html).toContain('aria-label="fixture:project-resize — fixture:project"');
  expect(html).toContain(
    'aria-label="fixture:project-restore — fixture:project"',
  );
  expect(html).toContain('aria-expanded="true"');
  expect(html).toContain('aria-valuenow="620"');
  expect(html).not.toContain('aria-label="fixture:project-expand"');
  expect(html).not.toContain('aria-valuenow="420"');
});
