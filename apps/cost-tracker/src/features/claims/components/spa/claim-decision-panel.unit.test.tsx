import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import type {
  ClaimDecisionInput,
  ClaimPanelAction,
  ClaimStatus,
} from "@/features/claims/types";

import { ClaimDecisionPanel } from "./claim-decision-panel";

const mocks = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock("@/features/shell/components/notifications", () => ({
  useNotifications: () => ({ show: mocks.notify }),
}));

beforeEach(() => {
  mocks.notify.mockReset();
});

const allActions = [
  "requestCorrection",
  "approve",
  "reject",
  "reopen",
  "markPaid",
  "correctPayment",
] as const;

beforeAll(() => {
  // jsdom lacks Popover, Web Animations and layout for focus targets.
  HTMLElement.prototype.showPopover = function () {
    this.style.display = "block";
  };
  HTMLElement.prototype.hidePopover = function () {
    this.style.display = "none";
  };
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.getClientRects = () => {
    const rects = [new DOMRect(0, 0, 100, 30)];
    return Object.assign(rects, {
      item: (index: number) => rects[index] ?? null,
    });
  };
});

type DecisionHandler = (
  action: ClaimPanelAction,
  input: ClaimDecisionInput,
) => Promise<void>;

function setup({
  status = "submitted",
  canReview = true,
  archived = false,
  onDecision = vi.fn<DecisionHandler>().mockResolvedValue(undefined),
}: {
  status?: ClaimStatus;
  canReview?: boolean;
  archived?: boolean;
  onDecision?: DecisionHandler;
} = {}) {
  const user = userEvent.setup();
  const view = render(
    <ClaimDecisionPanel
      archived={archived}
      canReview={canReview}
      correctionReason="Correct the receipt"
      onDecision={onDecision}
      partnershipId="partnership"
      projectName="Workshop"
      reimbursementAmountEur="100.00"
      status={status}
    />,
  );
  return { onDecision, user, ...view };
}

describe("ClaimDecisionPanel", () => {
  it.each<{
    status: ClaimStatus;
    actions: readonly string[];
  }>([
    {
      status: "submitted",
      actions: ["requestCorrection", "approve", "reject"],
    },
    { status: "rejected", actions: ["reopen"] },
    { status: "approved", actions: ["markPaid"] },
    { status: "paid", actions: ["correctPayment"] },
    { status: "correction_requested", actions: [] },
    { status: "in_preparation", actions: [] },
  ])("offers only lifecycle actions for $status", ({ status, actions }) => {
    setup({ status });
    for (const action of allActions) {
      expect(screen.queryByTestId(`claim-decision-${action}`)).toEqual(
        actions.includes(action) ? expect.any(HTMLElement) : null,
      );
    }
  });

  it.each([{ canReview: false }, { archived: true }])(
    "fails closed without decision controls: %o",
    (access) => {
      setup(access);
      expect(screen.getByTestId("claim-decision-panel")).toBeInTheDocument();
      expect(screen.queryAllByRole("button")).toHaveLength(0);
    },
  );

  it("uses a stable localized action label without the Project name", () => {
    setup();
    const action = screen.getByTestId("claim-decision-approve");
    expect(action).toHaveAccessibleName(/\S/);
    expect(action.getAttribute("aria-label")).not.toContain("Workshop");
  });

  it("restores focus to the invoking action on cancellation without writing", async () => {
    const { onDecision, user } = setup();
    const action = screen.getByTestId("claim-decision-approve");
    action.focus();
    await user.click(action);
    expect(
      await screen.findByTestId("claim-decision-confirmation"),
    ).toHaveAttribute("aria-modal", "true");
    await user.click(screen.getByTestId("claim-decision-cancel"));
    await waitFor(() => expect(action).toHaveFocus());
    expect(onDecision).not.toHaveBeenCalled();
  });

  it("closes with Escape and returns focus to the invoking action", async () => {
    const { onDecision, user } = setup();
    const action = screen.getByTestId("claim-decision-reject");
    action.focus();
    await user.click(action);
    expect(
      await screen.findByTestId("claim-decision-confirmation"),
    ).toHaveAttribute("data-open");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByTestId("claim-decision-confirmation"),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(action).toHaveFocus());
    expect(onDecision).not.toHaveBeenCalled();
  });

  it("labels and focuses the reason field, then returns focus to the decision heading after success", async () => {
    const { onDecision, user } = setup();
    await user.click(screen.getByTestId("claim-decision-requestCorrection"));
    const reason = screen.getByTestId("claim-decision-reason-requestCorrection");
    expect(reason).toHaveAccessibleName(/\S/);
    await waitFor(() => expect(reason).toHaveFocus());
    fireEvent.change(reason, { target: { value: "Correct the receipt" } });
    await user.click(
      screen.getByTestId("claim-decision-confirm-requestCorrection"),
    );
    await waitFor(() => expect(onDecision).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId("claim-decision-heading")).toHaveFocus(),
    );
    expect(
      screen.queryByTestId("claim-decision-confirmation"),
    ).not.toBeInTheDocument();
  });

  it("labels and focuses the payment amount field", async () => {
    const { user } = setup({ status: "approved" });
    await user.click(screen.getByTestId("claim-decision-markPaid"));
    const amount = screen.getByTestId("claim-decision-payment-amount");
    expect(amount).toHaveAccessibleName(/\S/);
    await waitFor(() => expect(amount).toHaveFocus());
  });

  it.each<{
    action: (typeof allActions)[number];
    status: ClaimStatus;
    value?: string;
    expected: Record<string, string>;
  }>([
    {
      action: "requestCorrection",
      status: "submitted",
      value: "  Correct the receipt  ",
      expected: { reason: "Correct the receipt" },
    },
    { action: "approve", status: "submitted", expected: {} },
    {
      action: "reject",
      status: "submitted",
      value: "  Ineligible cost  ",
      expected: { reason: "Ineligible cost" },
    },
    { action: "reopen", status: "rejected", expected: {} },
    {
      action: "markPaid",
      status: "approved",
      value: "100.00",
      expected: { amountEur: "100.00" },
    },
    {
      action: "correctPayment",
      status: "paid",
      value: "  Recorded in error  ",
      expected: { reason: "Recorded in error" },
    },
  ])(
    "confirms $action with validated input",
    async ({ action, status, value, expected }) => {
      const { onDecision, user } = setup({ status });
      await user.click(screen.getByTestId(`claim-decision-${action}`));
      if (value !== undefined) {
        const field =
          action === "markPaid"
            ? screen.getByTestId("claim-decision-payment-amount")
            : screen.getByTestId(`claim-decision-reason-${action}`);
        fireEvent.change(field, { target: { value } });
      }
      await user.click(screen.getByTestId(`claim-decision-confirm-${action}`));
      await waitFor(() =>
        expect(
          screen.queryByTestId("claim-decision-confirmation"),
        ).not.toBeInTheDocument(),
      );
      expect(onDecision).toHaveBeenCalledExactlyOnceWith(action, {
        partnershipId: "partnership",
        ...expected,
      });
    },
  );

  it.each(["requestCorrection", "reject"] as const)(
    "keeps an empty %s reason at its field without submitting",
    async (action) => {
      const { onDecision, user } = setup();
      await user.click(screen.getByTestId(`claim-decision-${action}`));
      await user.click(screen.getByTestId(`claim-decision-confirm-${action}`));
      expect(
        screen.getByTestId(`claim-decision-reason-${action}`),
      ).toHaveAttribute("aria-invalid", "true");
      expect(onDecision).not.toHaveBeenCalled();
      expect(
        screen.getByTestId("claim-decision-confirmation"),
      ).toBeInTheDocument();
    },
  );

  it("refuses an overlong trimmed payment-correction reason", async () => {
    const { onDecision, user } = setup({ status: "paid" });
    await user.click(screen.getByTestId("claim-decision-correctPayment"));
    const reason = screen.getByTestId("claim-decision-reason-correctPayment");
    fireEvent.change(reason, { target: { value: "x".repeat(2_001) } });
    await user.click(screen.getByTestId("claim-decision-confirm-correctPayment"));
    expect(reason).toHaveAttribute("aria-invalid", "true");
    expect(reason).toHaveValue("x".repeat(2_001));
    expect(onDecision).not.toHaveBeenCalled();
  });

  it.each([
    { amount: "", error: "required" },
    { amount: "12.3.4", error: "invalid" },
    { amount: "99.99", error: "mismatch" },
  ])("refuses a $error payment amount", async ({ amount, error }) => {
    const { onDecision, user } = setup({ status: "approved" });
    await user.click(screen.getByTestId("claim-decision-markPaid"));
    if (amount)
      fireEvent.change(screen.getByTestId("claim-decision-payment-amount"), {
        target: { value: amount },
      });
    await user.click(screen.getByTestId("claim-decision-confirm-markPaid"));
    expect(screen.getByTestId("claim-decision-payment-error")).toHaveAttribute(
      "data-error",
      error,
    );
    expect(onDecision).not.toHaveBeenCalled();
  });

  it("prevents duplicate submissions while the confirmed decision is pending", async () => {
    const pending = Promise.withResolvers<void>();
    const onDecision = vi.fn<DecisionHandler>().mockReturnValue(pending.promise);
    const { user } = setup({ status: "approved", onDecision });
    await user.click(screen.getByTestId("claim-decision-markPaid"));
    fireEvent.change(screen.getByTestId("claim-decision-payment-amount"), {
      target: { value: "100.00" },
    });
    const confirm = screen.getByTestId("claim-decision-confirm-markPaid");
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(onDecision).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("claim-decision-cancel")).toBeDisabled();
    await act(async () => pending.resolve());
    await waitFor(() =>
      expect(
        screen.queryByTestId("claim-decision-confirmation"),
      ).not.toBeInTheDocument(),
    );
  });

  it("keeps the confirmation and entered reason after a server failure for retry", async () => {
    const onDecision = vi
      .fn<DecisionHandler>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(undefined);
    const { user } = setup({ onDecision });
    await user.click(screen.getByTestId("claim-decision-requestCorrection"));
    const reason = screen.getByTestId("claim-decision-reason-requestCorrection");
    fireEvent.change(reason, { target: { value: "Correct the receipt" } });
    await user.click(
      screen.getByTestId("claim-decision-confirm-requestCorrection"),
    );
    await waitFor(() =>
      expect(mocks.notify).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" }),
      ),
    );
    expect(screen.queryByTestId("claim-decision-error")).toBeNull();
    expect(screen.getByTestId("claim-decision-confirmation")).toBeInTheDocument();
    expect(reason).toHaveValue("Correct the receipt");
    await user.click(
      screen.getByTestId("claim-decision-confirm-requestCorrection"),
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId("claim-decision-confirmation"),
      ).not.toBeInTheDocument(),
    );
    expect(onDecision).toHaveBeenCalledTimes(2);
  });

  it("closes an open confirmation when the Claim status no longer permits it", async () => {
    const { onDecision, rerender, user } = setup();
    await user.click(screen.getByTestId("claim-decision-requestCorrection"));
    rerender(
      <ClaimDecisionPanel
        archived={false}
        canReview
        onDecision={onDecision}
        partnershipId="partnership"
        projectName="Workshop"
        reimbursementAmountEur="100.00"
        status="correction_requested"
      />,
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId("claim-decision-confirmation"),
      ).not.toBeInTheDocument(),
    );
    expect(onDecision).not.toHaveBeenCalled();
  });

  it("closes an open confirmation when reviewer access is lost", async () => {
    const { onDecision, rerender, user } = setup();
    await user.click(screen.getByTestId("claim-decision-requestCorrection"));
    fireEvent.change(
      screen.getByTestId("claim-decision-reason-requestCorrection"),
      { target: { value: "Correct the receipt" } },
    );
    rerender(
      <ClaimDecisionPanel
        archived={false}
        canReview={false}
        onDecision={onDecision}
        partnershipId="partnership"
        projectName="Workshop"
        reimbursementAmountEur="100.00"
        status="submitted"
      />,
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId("claim-decision-confirmation"),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByTestId("claim-decision-requestCorrection")).toBeNull();
    expect(onDecision).not.toHaveBeenCalled();
  });
});
