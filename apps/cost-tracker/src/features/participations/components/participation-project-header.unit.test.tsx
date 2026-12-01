import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ParticipationProjectHeader } from "@/features/participations/components/participation-project-header";

it("presents project context and numeric totals", () => {
  render(
    <ParticipationProjectHeader
      name="Workshop"
      period="2026"
      location={<span data-testid="context">Berlin</span>}
      organizations={[{ label: "Host", names: ["Example"], kind: "host" }]}
      status={<span data-testid="status">Active</span>}
      metrics={[{ label: "Participants", value: 3 }]}
    />,
  );
  expect(screen.getByRole("heading", { level: 2 })).toHaveAttribute(
    "data-project-name",
    "Workshop",
  );
  expect(screen.getByTestId("context")).toBeVisible();
  expect(screen.getByTestId("status")).toBeVisible();
  const facts = screen.getByTestId("project-context-facts");
  const terms = within(facts).getAllByRole("term");
  expect(terms).toHaveLength(4);
  for (const term of terms) {
    expect(term.nextElementSibling?.tagName).toBe("DD");
  }
  expect(within(facts).getAllByRole("definition")).toHaveLength(4);
  expect(
    within(screen.getByTestId("project-metrics")).getByRole("definition"),
  ).toHaveAttribute("data-metric-value", "3");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("renders multiple counterpart names as separate values in one fact", () => {
  render(
    <ParticipationProjectHeader
      name="Workshop"
      period="2026"
      location="Berlin"
      organizations={[
        { label: "Partners", names: ["Alpha", "Beta"], kind: "partner" },
      ]}
      status="Active"
      metrics={[]}
    />,
  );
  const facts = screen.getByTestId("project-context-facts");
  expect(within(facts).getAllByRole("term")).toHaveLength(4);
  const partners = facts.querySelectorAll("[data-partner-name]");
  expect(
    Array.from(partners, (partner) => partner.getAttribute("data-partner-name")),
  ).toEqual(["Alpha", "Beta"]);
  expect(partners[0]?.parentElement).toBe(partners[1]?.parentElement);
  expect(partners[0]?.parentElement?.tagName).toBe("DD");
});
