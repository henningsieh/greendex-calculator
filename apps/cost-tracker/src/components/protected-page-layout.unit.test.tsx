import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { ProtectedPageLayout } from "@/components/protected-page-layout";

it("places the header before the body in a single gap owner", () => {
  render(
    <ProtectedPageLayout header={<h1>Page heading</h1>}>
      <button>First action</button>
    </ProtectedPageLayout>,
  );
  const header = screen.getByTestId("protected-page-header");
  const body = screen.getByTestId("protected-page-body");
  expect(header).toContainElement(screen.getByRole("heading"));
  expect(body).toContainElement(screen.getByRole("button"));
  expect(header.nextElementSibling).toBe(body);
  expect(header.parentElement).toHaveClass("gap-6");
});
