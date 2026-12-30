import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { PartnerClaimPayout } from "@/features/claims/components/spa/partner-claim-payout";
import type { PartnerClaimPayout as Payout } from "@/features/claims/types";
import { createSafeFieldIssue } from "@/lib/orpc/error-contract";
import {
  getHTTPErrorPresentation,
  getORPCErrorPresentation,
} from "@/lib/orpc/error-message";
import { createSituationErrors } from "@/lib/orpc/errors";
import messages from "@/messages/en-GB";

const mocks = vi.hoisted(() => ({
  saveDraft: vi.fn(),
  selectAccount: vi.fn(),
  createAccount: vi.fn(),
  notify: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/features/shell/components/notifications", () => ({
  useNotifications: () => ({ show: mocks.notify }),
}));

vi.mock("@/lib/orpc/orpc", () => ({
  orpc: {
    claims: {
      saveDraft: mocks.saveDraft,
      selectPayoutAccount: mocks.selectAccount,
      createPayoutAccount: mocks.createAccount,
    },
  },
  orpcQuery: {
    claims: {
      listPayoutAccounts: { queryKey: () => ["partner-claim-payout"] },
      createPayoutAccount: {
        mutationOptions: (options: object) => ({
          ...options,
          mutationFn: mocks.createAccount,
        }),
      },
      selectPayoutAccount: {
        mutationOptions: (options: object) => ({
          ...options,
          mutationFn: mocks.selectAccount,
        }),
      },
    },
  },
}));

vi.mock("@/lib/orpc/error-presentation", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/orpc/error-presentation")>();
  return {
    ...original,
    ErrorPresentation: function ObservedErrorPresentation(
      props: ComponentProps<typeof original.ErrorPresentation>,
    ) {
      const presentation =
        props.httpStatus === undefined
          ? getORPCErrorPresentation(props.error)
          : getHTTPErrorPresentation(props.error, props.httpStatus);
      return (
        <div data-error-key={presentation.key}>
          <original.ErrorPresentation {...props} />
        </div>
      );
    },
  };
});

const account = {
  id: "account",
  accountHolder: "Partner",
  iban: "DE02120300000000202051",
  bic: null,
};

function payout(selectedPayoutAccountId: string | null): Payout {
  return {
    accounts: account ? [account] : [],
    selectedPayoutAccountId,
  };
}

function renderPayout(
  selected: string | null = account.id,
  { editable = true }: { editable?: boolean } = {},
) {
  const client = new QueryClient();
  return renderWithMessages(
    <QueryClientProvider client={client}>
      <PartnerClaimPayout
        partnershipId="partnership"
        organizationId="partner"
        draft={null}
        payout={payout(selected)}
        editable={editable}
        refresh={mocks.refresh}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.refresh.mockResolvedValue(undefined);
  mocks.saveDraft.mockResolvedValue({
    id: "claim",
    partnershipId: "partnership",
    status: "in_preparation",
  });
});

describe("first explicit Claim save", () => {
  it("does not write on render and saves once with the selected account", async () => {
    const user = userEvent.setup();
    renderPayout();
    const save = screen.getByTestId("partner-claim-save");
    expect(save).toHaveAttribute("data-draft-status", "none");
    expect(mocks.saveDraft).not.toHaveBeenCalled();
    expect(mocks.createAccount).not.toHaveBeenCalled();
    expect(mocks.selectAccount).not.toHaveBeenCalled();

    await user.click(save);

    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
    expect(mocks.saveDraft).toHaveBeenCalledExactlyOnceWith({
      partnershipId: "partnership",
    });
    expect(mocks.createAccount).not.toHaveBeenCalled();
    expect(mocks.selectAccount).not.toHaveBeenCalled();
  });

  it("allows the attempt without an account and presents the server refusal", async () => {
    const user = userEvent.setup();
    mocks.saveDraft.mockRejectedValue(
      createSituationErrors().payoutAccountRequired(),
    );
    renderPayout(null);
    const save = screen.getByTestId("partner-claim-save");
    expect(save).toBeEnabled();

    await user.click(save);

    expect(await screen.findByRole("alert")).toContainElement(
      screen
        .getByTestId("partner-claim-payout")
        .querySelector('[data-error-key="PAYOUT_ACCOUNT_REQUIRED"]'),
    );
    expect(mocks.saveDraft).toHaveBeenCalledOnce();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("retries the same explicit save without creating another record", async () => {
    const user = userEvent.setup();
    renderPayout();
    const save = screen.getByTestId("partner-claim-save");
    await user.click(save);
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
    await user.click(save);
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(2));
    expect(mocks.saveDraft).toHaveBeenCalledTimes(2);
    expect(mocks.saveDraft).toHaveBeenNthCalledWith(1, {
      partnershipId: "partnership",
    });
    expect(mocks.saveDraft).toHaveBeenNthCalledWith(2, {
      partnershipId: "partnership",
    });
    expect(mocks.createAccount).not.toHaveBeenCalled();
    expect(mocks.selectAccount).not.toHaveBeenCalled();
  });

  it("exposes named controls and the save action to ui-sdk agents", async () => {
    const agent = createAgent();
    renderPayout();
    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");
    for (const entry of components) expect(entry.label).toBeTruthy();
    const refs = [
      messages.claims.workspace.payout.accountHolder,
      messages.claims.workspace.payout.iban,
      messages.claims.workspace.payout.bic,
      messages.claims.workspace.save,
    ];
    const labels = components.map((entry) => entry.label);
    for (const ref of refs) expect(labels).toContain(ref);

    const result = await agent.act({
      steps: [
        {
          ref: messages.claims.workspace.payout.accountHolder,
          action: "setValue",
          args: ["Agent Holder"],
        },
        {
          ref: messages.claims.workspace.payout.iban,
          action: "setValue",
          args: ["DE02120300000000202051"],
        },
        { ref: messages.claims.workspace.save, action: "press" },
      ],
    });

    expect(result.ok, result.error?.message).toBe(true);
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalledOnce());
  });

  it("maps local and server validation to the affected account field", async () => {
    const user = userEvent.setup();
    renderPayout();
    const form = screen.getByTestId("payout-account-form");
    await user.type(within(form).getByTestId("payout-account-holder"), "Agent");
    await user.type(within(form).getByTestId("payout-account-iban"), "DE");
    await user.click(screen.getByTestId("payout-account-create"));

    expect(mocks.createAccount).not.toHaveBeenCalled();
    const iban = within(form).getByTestId("payout-account-iban");
    expect(iban).toHaveAttribute("aria-invalid", "true");
    expect(iban).toHaveAccessibleDescription(
      messages.apiErrors.details.ibanInvalid,
    );

    await user.clear(within(form).getByTestId("payout-account-iban"));
    await user.type(
      within(form).getByTestId("payout-account-iban"),
      "DE02120300000000202051",
    );
    mocks.createAccount.mockRejectedValueOnce(
      createSituationErrors().invalidInputWithIssues([
        createSafeFieldIssue("ibanInvalid", ["iban"]),
      ]),
    );
    await user.click(screen.getByTestId("payout-account-create"));

    expect(mocks.createAccount).toHaveBeenCalledOnce();
    expect(iban).toHaveAttribute("aria-invalid", "true");
    expect(iban).toHaveAccessibleDescription(
      messages.apiErrors.details.ibanInvalid,
    );
  });

  it("keeps account creation available but selection disabled while the Claim is locked", () => {
    renderPayout(account.id, { editable: false });
    expect(screen.getByTestId("payout-account-create")).toBeVisible();
    expect(screen.getByTestId("payout-account-radio-account")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.queryByTestId("partner-claim-save")).not.toBeInTheDocument();
  });
});
