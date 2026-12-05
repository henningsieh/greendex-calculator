import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { participationPath } from "@/app/paths";
import { BadgeSkeleton } from "@/components/badge-skeleton";
import { ButtonLink } from "@/components/button-link";
import { CountryValue } from "@/components/country-value";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLineSkeleton } from "@/features/participations/components/field-line-skeleton";
import {
  ParticipantCard,
  ParticipantGrid,
} from "@/features/participations/components/participant-card";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ParticipantCard", () => {
  it("keeps the visible value selected when resizing makes it overflow", () => {
    let resize: () => void = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const email = "participant@example.org";
    const width = vi
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockReturnValue(240);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(180);
    const { container } = render(
      <ParticipantCard
        name={null}
        status={null}
        fields={[{ label: "Email", value: email }]}
      />,
    );
    const field = container.querySelector("dd");
    const value = field?.querySelector("bdi");
    const selection = document.getSelection();
    if (!field || !value || !selection)
      throw new Error("Missing field selection");

    expect(within(field).queryByRole("button")).not.toBeInTheDocument();
    selection.selectAllChildren(value);
    try {
      width.mockReturnValue(120);
      act(() => resize());
      expect(within(field).getByRole("button")).toBeVisible();
      expect(selection.toString()).toBe(email);

      width.mockReturnValue(240);
      act(() => resize());
      expect(within(field).queryByRole("button")).not.toBeInTheDocument();
      expect(selection.toString()).toBe(email);
    } finally {
      selection.removeAllRanges();
    }
  });

  it("preserves the full payload and reveals clipped values by keyboard", async () => {
    const user = userEvent.setup();
    const name = "Mariam".repeat(40);
    const email = `${"very-long-address".repeat(8)}@example.org`;
    const phone = 123456789;
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(120);
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(
      function (this: HTMLElement) {
        return this.tagName === "BDI" ? 240 : 120;
      },
    );
    const { container } = renderWithMessages(
      <ParticipantCard
        name={name}
        titleId="participant-title"
        status={<Badge data-testid="agreement-state">Complete</Badge>}
        fields={[
          { label: "Email", value: email },
          { label: "Number", value: phone },
          { label: "Country", value: <CountryValue code="PT" truncate /> },
        ]}
        actions={[
          <ButtonLink
            key="details"
            href={participationPath("partner-1", "p1")}
            describedBy="participant-title"
          >
            Details
          </ButtonLink>,
          <Button key="remove" disabled>
            Remove
          </Button>,
        ]}
      />,
    );

    const heading = screen.getByRole("heading", { level: 3 });
    const nameTrigger = within(heading).getByRole("button");
    const emailField = container.querySelector("dd[data-field-value]");
    if (!(emailField instanceof HTMLElement))
      throw new Error("Missing email field");
    const emailTrigger = within(emailField).getByRole("button");
    expect(emailField).toHaveAttribute("data-field-value", email);
    expect(nameTrigger).toHaveAccessibleName(name);
    expect(emailTrigger).toHaveAccessibleName(email);
    expect(container.querySelector("dd [data-country='PT'] svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(container.querySelectorAll("dt")).toHaveLength(3);

    await user.tab();
    expect(nameTrigger).toHaveFocus();
    await user.tab();
    expect(emailTrigger).toHaveFocus();
    await user.keyboard("{Enter}");
    const disclosure = await screen.findByRole("dialog");
    expect(disclosure).toHaveAccessibleName(email);
    expect(emailTrigger).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(emailTrigger).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link")).toHaveFocus();
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/en-GB/partnerships/partner-1/participations/p1",
    );
    expect(screen.getByRole("link")).toHaveAccessibleDescription(name);
    expect(screen.getAllByRole("button").at(-1)).toBeDisabled();
  });

  it("keeps matched field slots while hiding loading cards from assistive technology", () => {
    const pending = render(
      <ParticipantGrid>
        <li>
          <ParticipantCard
            name={<FieldLineSkeleton className="w-24" />}
            status={<BadgeSkeleton label="Complete" variant="secondary" />}
            fields={[
              { label: "Email", value: <FieldLineSkeleton className="w-32" /> },
              { label: "Country", value: <FieldLineSkeleton className="w-20" /> },
            ]}
          />
        </li>
      </ParticipantGrid>,
    );
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(pending.container.querySelector("ul")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    const countFieldSlots = () => [
      pending.container.querySelectorAll("dl > dt").length,
      pending.container.querySelectorAll("dl > dd").length,
    ];
    expect(countFieldSlots()).toEqual([2, 2]);
    pending.rerender(
      <ParticipantGrid label="Participants">
        <li>
          <ParticipantCard
            name="Sam"
            status={<Badge>Complete</Badge>}
            fields={[
              { label: "Email", value: "sam@example.org" },
              { label: "Country", value: "DE" },
            ]}
          />
        </li>
      </ParticipantGrid>,
    );
    expect(screen.getByRole("list")).toBeVisible();
    expect(screen.getByRole("heading", { level: 3 })).toBeVisible();
    expect(countFieldSlots()).toEqual([2, 2]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
