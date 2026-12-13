import { fireEvent, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { ProjectOrder } from "@/features/projects/components/spa/project-order";
import { DEFAULT_PROJECT_SORT } from "@/features/projects/validation-schemas";

const agent = createAgent();
it("exposes named sorting controls and promotes a tie-breaker without reversing it", async () => {
  const change = vi.fn();
  renderWithMessages(
    <ProjectOrder order={DEFAULT_PROJECT_SORT} change={change} />,
  );
  const controls = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more");
  for (const control of controls) expect(control.label).toBeTruthy();
  const label = screen
    .getByTestId("project-sort-up-startDate")
    .getAttribute("aria-label");
  const action = controls.find((control) => control.label === label);
  if (!action) throw new Error("Missing sort action");
  const result = await agent.act({
    steps: [{ ref: action.ref, action: "press" }],
  });
  expect(result.ok).toBe(true);
  expect(change).toHaveBeenCalledWith([...DEFAULT_PROJECT_SORT].reverse());
});
it("adds unused fields, reverses a single level and keeps the last level", () => {
  const change = vi.fn();
  renderWithMessages(
    <ProjectOrder
      order={[{ field: "name", direction: "asc" }]}
      change={change}
    />,
  );
  expect(screen.queryByTestId("project-sort-add-name")).not.toBeInTheDocument();
  fireEvent.click(screen.getByTestId("project-sort-add-country"));
  expect(change).toHaveBeenLastCalledWith([
    { field: "name", direction: "asc" },
    { field: "country", direction: "asc" },
  ]);
  fireEvent.click(screen.getByTestId("project-sort-direction-name"));
  expect(change).toHaveBeenLastCalledWith([{ field: "name", direction: "desc" }]);
  expect(
    screen
      .getByTestId("project-sort-rule-name")
      .querySelectorAll("button:disabled"),
  ).toHaveLength(3);
});
