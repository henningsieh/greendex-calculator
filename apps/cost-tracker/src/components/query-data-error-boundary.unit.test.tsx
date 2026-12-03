import { ORPCError } from "@orpc/client";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import {
  PartnerGuideActionBar,
  PartnerGuideDialog,
} from "@/features/partnerships/components/partner-guide-dialog";
import type { LanguageCode } from "@/lib/i18n/types";
import { createSituationErrors } from "@/lib/orpc/errors";

let shouldThrow = true;

function FailingProjectDataView({ error }: { error: Error }) {
  if (shouldThrow) {
    throw error;
  }

  return <p data-testid="project-data-loaded" />;
}

describe("ProjectDataErrorBoundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("offers retry recovery for typed oRPC access errors", () => {
    shouldThrow = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <ProjectDataErrorBoundary resource="Projects">
        <FailingProjectDataView error={new ORPCError("FORBIDDEN")} />
      </ProjectDataErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("retry-project-data")).toBeTruthy();
  });

  it("offers retry recovery for an unavailable service", () => {
    shouldThrow = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <ProjectDataErrorBoundary resource="Projects">
        <FailingProjectDataView
          error={
            new ORPCError("SERVICE_UNAVAILABLE", {
              message: "database password leaked",
            })
          }
        />
      </ProjectDataErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("retry-project-data")).toBeEnabled();
  });

  it("offers sign-in recovery for an expired oRPC session", () => {
    shouldThrow = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <ProjectDataErrorBoundary resource="Projects">
        <FailingProjectDataView error={new ORPCError("UNAUTHORIZED")} />
      </ProjectDataErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("project-data-sign-in").getAttribute("href")).toBe(
      "/en-GB/login",
    );
  });

  it("resets its boundary so Project data can be retried", async () => {
    shouldThrow = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <ProjectDataErrorBoundary resource="the dashboard">
        <FailingProjectDataView error={new Error("database connection failed")} />
      </ProjectDataErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();

    shouldThrow = false;
    screen.getByTestId("retry-project-data").click();

    await waitFor(() => {
      expect(screen.getByTestId("project-data-loaded")).toBeTruthy();
    });
  });

  it("keeps the Partner guide operable when creation options fail", async () => {
    shouldThrow = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(
      <PartnerGuideDialog>
        <ProjectDataErrorBoundary
          fallbackActions={<PartnerGuideActionBar />}
          resource="Project Partnerships"
        >
          <FailingProjectDataView error={new ORPCError("SERVICE_UNAVAILABLE")} />
        </ProjectDataErrorBoundary>
      </PartnerGuideDialog>,
    );

    expect(screen.getByTestId("retry-project-data")).toBeEnabled();
    await user.click(screen.getByTestId("partner-guide-trigger"));
    expect(screen.getByTestId("partner-guide-dialog")).toBeVisible();
  });
});

it.each([
  createSituationErrors().notMember(),
  createSituationErrors().notFound(),
  createSituationErrors().conflict(),
  createSituationErrors().incompleteProfile(),
  createSituationErrors().invalidCredentials(),
])("non-session $code/$data.reason has retry, not sign-in recovery", (error) => {
  shouldThrow = true;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  render(
    <ProjectDataErrorBoundary resource="Projects">
      <FailingProjectDataView error={error} />
    </ProjectDataErrorBoundary>,
  );
  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(screen.getByTestId("retry-project-data")).toBeTruthy();
  expect(screen.queryByTestId("project-data-sign-in")).toBeNull();
  vi.restoreAllMocks();
});

it.each(["en-GB", "de"] satisfies LanguageCode[])(
  "preserves session recovery in %s",
  (locale) => {
    shouldThrow = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <ProjectDataErrorBoundary resource="Projects">
        <FailingProjectDataView
          error={createSituationErrors().unauthenticated()}
        />
      </ProjectDataErrorBoundary>,
      { locale },
    );
    expect(screen.getByTestId("project-data-sign-in")).toHaveAttribute(
      "href",
      `/${locale}/login`,
    );
    expect(screen.queryByTestId("retry-project-data")).toBeNull();
    vi.restoreAllMocks();
  },
);
