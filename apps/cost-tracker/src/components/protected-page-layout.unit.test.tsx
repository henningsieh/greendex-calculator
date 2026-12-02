import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { use } from "react";
import { expect, it } from "vitest";

import { messages } from "@/__tests__/i18n";
import { ProtectedPageLayout } from "@/components/protected-page-layout";

it("keeps the real header visible while the body suspends", () => {
  const pending = new Promise<string>(() => {});
  function Body() {
    return <p>{use(pending)}</p>;
  }
  render(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <ProtectedPageLayout
        header={{ page: "project", title: "Ready project" }}
        bodyFallback={<p data-testid="body-fallback">Loading body</p>}
      >
        <Body />
      </ProtectedPageLayout>
    </NextIntlClientProvider>,
  );
  const header = screen.getByTestId("protected-page-header");
  const body = screen.getByTestId("protected-page-body");
  expect(within(header).getByRole("heading", { level: 1 })).toBeVisible();
  expect(within(body).getByTestId("body-fallback")).toBeVisible();
  expect(header.nextElementSibling).toBe(body);
  expect(header.parentElement).toHaveClass("gap-6");
});

it("does not render a body for a header-only page", () => {
  render(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <ProtectedPageLayout header={{ page: "partnership", title: "Partner" }} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
  expect(screen.queryByTestId("protected-page-body")).not.toBeInTheDocument();
});

it("places the page hook, focus target and width on the shared frame", () => {
  const ref = { current: null as HTMLDivElement | null };
  render(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <ProtectedPageLayout
        header={{ page: "project", title: "Ready project" }}
        frameProps={{ "data-testid": "workspace", ref, tabIndex: -1 }}
        narrow
      >
        <p>Body</p>
      </ProtectedPageLayout>
    </NextIntlClientProvider>,
  );
  const frame = screen.getByTestId("workspace");
  expect(ref.current).toBe(frame);
  expect(frame).toHaveAttribute("tabindex", "-1");
  expect(frame).toHaveClass("max-w-5xl");
  expect(frame).toContainElement(screen.getByTestId("protected-page-header"));
  expect(frame).toContainElement(screen.getByTestId("protected-page-body"));
});
