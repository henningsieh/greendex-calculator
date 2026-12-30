import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ClaimHistory } from "@/features/claims/components/spa/claim-history";
import type { Outputs } from "@/lib/orpc/router";

type History = Outputs["claims"]["getHistory"];
const events: History = [
  {
    eventType: "submitted",
    actorUserId: "actor-partner",
    occurredAt: new Date("2026-01-02T10:00:00.000Z"),
    reason: null,
  },
  {
    eventType: "correction_requested",
    actorUserId: "actor-host",
    occurredAt: new Date("2026-01-03T11:30:00.000Z"),
    reason: "Attach the missing ticket",
  },
  {
    eventType: "paid",
    actorUserId: "actor-host",
    occurredAt: new Date("2026-01-04T12:45:00.000Z"),
    reason: null,
  },
];

describe("Claim history", () => {
  it("renders an empty history state without a timeline", () => {
    render(<ClaimHistory events={[]} />);

    expect(screen.getByTestId("claim-history")).toBeInTheDocument();
    expect(screen.getByTestId("claim-history-empty")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("keeps events chronological with labels, times, actors and optional reasons", () => {
    render(<ClaimHistory events={events} />);

    expect(screen.getByTestId("claim-history")).toBeInTheDocument();
    expect(screen.queryByTestId("claim-history-empty")).toBeNull();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.getAttribute("data-history-event"))).toEqual(
      events.map((event) => event.eventType),
    );
    items.forEach((item, index) => {
      const event = events[index]!;
      expect(item).toHaveAttribute("data-actor-id", event.actorUserId);
      expect(item.querySelector("time")).toHaveAttribute(
        "dateTime",
        event.occurredAt.toISOString(),
      );
      expect(
        item.querySelector(`[data-message="history.${event.eventType}"]`),
      ).not.toBeNull();
      expect(within(item).getByTestId("history-actor")).toBeInTheDocument();
    });
    expect(screen.getAllByTestId("history-reason")).toHaveLength(1);

    const reasonItem = items[1]!;
    expect(within(reasonItem).getByTestId("history-reason")).toBeInTheDocument();
    expect(within(items[0]!).queryByTestId("history-reason")).toBeNull();
    expect(within(items[2]!).queryByTestId("history-reason")).toBeNull();
  });
});
