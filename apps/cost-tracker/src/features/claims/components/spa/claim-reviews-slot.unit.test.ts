import { NextIntlClientProvider } from "@greendex/i18n/client";
import { ORPCError } from "@orpc/server";
import { createElement, type ComponentType } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/en-GB";

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  session: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/claims/queue-page-access.server", () => ({
  resolveClaimQueuePageAccess: mocks.access,
}));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/features/claims/components/spa/claim-queue-context", async () => {
  const { createElement } = await import("react");
  return {
    ClaimQueueContext: (props: { partnershipId: string | null }) =>
      createElement("div", {
        "data-partnership-id": props.partnershipId ?? "",
        "data-testid": "claim-queue-context",
      }),
  };
});
vi.mock("@/features/claims/components/spa/claim-review-main", async () => {
  const { createElement } = await import("react");
  return {
    ClaimReviewsIndex: () =>
      createElement("div", { "data-testid": "claim-reviews-index" }),
    ClaimReviewMain: (props: { partnershipId: string }) =>
      createElement("div", {
        "data-partnership-id": props.partnershipId,
        "data-testid": "claim-review-main",
      }),
  };
});
vi.mock("@/features/claims/components/spa/claim-review-panel", async () => {
  const { createElement } = await import("react");
  return {
    ClaimReviewPanel: (props: { partnershipId: string }) =>
      createElement("div", {
        "data-partnership-id": props.partnershipId,
        "data-testid": "claim-review-panel",
      }),
  };
});
vi.mock("@/features/claims/components/spa/claim-panel-empty", async () => {
  const { createElement } = await import("react");
  return {
    ClaimPanelEmpty: () =>
      createElement("div", { "data-testid": "claim-panel-empty" }),
  };
});
vi.mock(
  "@/features/claims/components/spa/claim-queue-context-skeleton",
  async () => {
    const { createElement } = await import("react");
    return {
      ClaimReviewsContextSkeleton: () =>
        createElement("div", { "data-testid": "context-skeleton" }),
      ClaimReviewsRowsSkeleton: () => null,
    };
  },
);
vi.mock(
  "@/features/claims/components/spa/claim-review-main-skeleton",
  async () => {
    const { createElement } = await import("react");
    return {
      ClaimReviewsMainSkeleton: () =>
        createElement("div", { "data-testid": "main-skeleton" }),
    };
  },
);
vi.mock("@/features/claims/components/spa/claim-reviews-skeleton", async () => {
  const { createElement } = await import("react");
  return {
    ClaimPanelSkeleton: () =>
      createElement("div", { "data-testid": "panel-skeleton" }),
  };
});

const { ClaimReviewsSlot } =
  await import("@/features/claims/components/spa/claim-reviews-slot");

async function renderSlot(
  slot: "context" | "main" | "panel",
  partnershipId?: string,
) {
  const stream = await renderToReadableStream(
    createElement(
      NextIntlClientProvider as unknown as ComponentType<Record<string, unknown>>,
      { locale: "en-GB", messages, timeZone: "UTC" },
      createElement(ClaimReviewsSlot, {
        slot,
        params: partnershipId ? Promise.resolve({ partnershipId }) : undefined,
      }),
    ),
  );
  await stream.allReady;
  return new Response(stream).text();
}

describe("Claim Reviews slot wiring", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.access.mockResolvedValue(true);
    mocks.session.mockResolvedValue({
      session: { activeOrganizationId: "org-a" },
    });
  });

  it("renders the index, context and empty panel without a selection", async () => {
    const main = await renderSlot("main");
    expect(main).toContain('data-testid="claim-reviews-index"');
    expect(main).not.toContain("claim-review-main");

    const context = await renderSlot("context");
    expect(context).toContain('data-testid="claim-queue-context"');
    expect(context).toContain('data-partnership-id=""');

    const panel = await renderSlot("panel");
    expect(panel).toContain('data-testid="claim-panel-empty"');
  });

  it("passes the selected partnership into context, main and panel slots", async () => {
    const context = await renderSlot("context", "partnership-one");
    expect(context).toContain('data-partnership-id="partnership-one"');

    const main = await renderSlot("main", "partnership-one");
    expect(main).toContain('data-testid="claim-review-main"');
    expect(main).toContain('data-partnership-id="partnership-one"');

    const panel = await renderSlot("panel", "partnership-one");
    expect(panel).toContain('data-testid="claim-review-panel"');
    expect(panel).toContain('data-partnership-id="partnership-one"');
  });

  it("renders only the main denied state when the queue gate refuses access", async () => {
    mocks.access.mockRejectedValue(
      new ORPCError("FORBIDDEN", { message: "Access denied" }),
    );

    const main = await renderSlot("main", "partnership-one");
    expect(main).toContain('data-testid="claim-reviews-denied"');
    expect(main).not.toContain("claim-review-main");
    expect(main).not.toContain("claim-reviews-index");

    expect(await renderSlot("context", "partnership-one")).not.toContain(
      "claim-queue-context",
    );
    expect(await renderSlot("panel", "partnership-one")).not.toContain(
      "claim-review-panel",
    );
  });
});
