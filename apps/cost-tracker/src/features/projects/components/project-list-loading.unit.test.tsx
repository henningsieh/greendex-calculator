import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ProjectListLoading } from "@/features/projects/components/project-list-loading";
import { ProjectListResultsLoading } from "@/features/projects/components/project-list-results-loading";
import { ProjectsPageLoading } from "@/features/projects/components/projects-page-loading";

describe("Projects loading", () => {
  it.each([ProjectsPageLoading, ProjectListLoading])(
    "keeps the scope and filter shell without guessed results",
    (Fallback) => {
      const { container } = render(<Fallback />);

      expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
      expect(screen.getByRole("tablist", { hidden: true })).toHaveAttribute(
        "aria-hidden",
        "true",
      );
      expect(container.querySelector("details[inert]")).toBeInTheDocument();
      expect(screen.queryByTestId("project-list-metrics")).toBeNull();
      expect(container.querySelector('[data-slot="card"]')).toBeNull();
      expect(screen.queryByTestId("project-table-skeleton")).toBeNull();
      expect(screen.queryByTestId("next-project-page")).toBeNull();
    },
  );

  it("announces pending results without showing a placeholder register", () => {
    const { container } = render(<ProjectListResultsLoading />);

    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByTestId("project-list-metrics")).toBeNull();
    expect(screen.queryByTestId("loading-skeleton")).toBeNull();
    expect(container.querySelector('[data-slot="card"]')).toBeNull();
  });
});
