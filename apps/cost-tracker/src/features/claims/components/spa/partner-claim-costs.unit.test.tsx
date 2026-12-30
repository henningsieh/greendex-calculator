import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { PartnerClaimCosts } from "@/features/claims/components/spa/partner-claim-costs";
import type {
  ClaimCost,
  ClaimRelevantParticipation,
} from "@/features/claims/types";

const mocks = vi.hoisted(() => ({
  notify: vi.fn(),
  refresh: vi.fn(),
  saveCost: vi.fn(),
}));

vi.mock("@/features/shell/components/notifications", () => ({
  useNotifications: () => ({ show: mocks.notify }),
}));

vi.mock("@/lib/orpc/orpc", () => ({
  orpc: { costs: { save: mocks.saveCost } },
}));

const participants = [
  {
    id: "person-one",
    displayName: "Robin",
    projectId: "project",
    representedOrganizationId: "partner",
    email: null,
    userId: null,
    country: null,
  },
] satisfies ClaimRelevantParticipation[];

function cost(
  id: string,
  transportProfile: string,
  amountEur: string,
): ClaimCost {
  return {
    id,
    transportProfile,
    amountEur,
    allocationMethod: "equal",
    allocations: [
      {
        projectParticipantId: "person-one",
        percentage: null,
        amountEur,
      },
    ],
    proofDocumentIds: [],
  };
}

function renderCosts() {
  return renderWithMessages(
    <PartnerClaimCosts
      partnershipId="partnership"
      participants={participants}
      entries={[
        cost("cost-a", "train", "120.00"),
        cost("cost-b", "bus", "45.00"),
      ]}
      documents={[]}
      editable
      refresh={mocks.refresh}
    />,
  );
}

function deferredSave() {
  let resolve: (value: unknown) => void = () => {};
  mocks.saveCost.mockImplementation(
    () =>
      new Promise((next) => {
        resolve = next;
      }),
  );
  return (value: unknown = {}) => resolve(value);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.refresh.mockResolvedValue(undefined);
  mocks.saveCost.mockReset();
});

describe("PartnerClaimCosts pending edits", () => {
  it("disables entry edit controls while a cost save is pending", async () => {
    const resolveSave = deferredSave();
    const user = userEvent.setup();
    renderCosts();

    await user.click(screen.getByTestId("partner-cost-edit-cost-a"));
    expect(screen.getByTestId("partner-cost-amount")).toHaveValue("120.00");

    await user.click(screen.getByTestId("partner-cost-save"));

    await waitFor(() => expect(mocks.saveCost).toHaveBeenCalledOnce());
    expect(screen.getByTestId("partner-cost-edit-cost-a")).toBeDisabled();
    expect(screen.getByTestId("partner-cost-edit-cost-b")).toBeDisabled();

    fireEvent.click(screen.getByTestId("partner-cost-edit-cost-b"));
    expect(screen.getByTestId("partner-cost-amount")).toHaveValue("120.00");

    resolveSave();
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
    expect(screen.getByTestId("partner-cost-edit-cost-b")).toBeEnabled();
  });

  it("keeps the in-progress editor while a save is pending and resets after it finishes", async () => {
    const resolveSave = deferredSave();
    const user = userEvent.setup();
    renderCosts();

    await user.click(screen.getByTestId("partner-cost-edit-cost-a"));
    expect(screen.getByTestId("partner-cost-amount")).toHaveValue("120.00");

    const form = screen.getByTestId("partner-cost-amount").closest("form");
    await act(async () => {
      fireEvent.submit(form!);
      await new Promise((resolve) => setTimeout(resolve, 0));
      fireEvent.click(screen.getByTestId("partner-cost-edit-cost-b"));
    });

    await waitFor(() => expect(mocks.saveCost).toHaveBeenCalledOnce());
    expect(mocks.saveCost).toHaveBeenCalledWith(
      expect.objectContaining({ entryId: "cost-a" }),
    );
    expect(screen.getByTestId("partner-cost-amount")).toHaveValue("120.00");

    resolveSave();
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
    expect(screen.getByTestId("partner-cost-amount")).toHaveValue("");
    expect(screen.getByTestId("partner-cost-edit-cost-a")).toBeEnabled();
  });
});
