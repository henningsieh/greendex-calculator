import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { PayoutAccountDetails } from "@/features/claims/components/spa/payout-account-display";
import { PayoutAccountSelector } from "@/features/claims/components/spa/payout-account-selector";
import { PayoutAccountsPanel } from "@/features/claims/components/spa/payout-accounts-panel";
import type { Partner } from "@/features/participations/components/spa/workspace-data";

type OrganizationContext = {
  organizationId: string;
  role: string;
  userId: string;
} | null;

const mocks = vi.hoisted(() => ({
  context: {
    organizationId: "org-a",
    role: "owner",
    userId: "user",
  } as OrganizationContext,
  listPayoutAccounts: vi.fn(),
  getDraft: vi.fn(),
  createPayoutAccount: vi.fn(),
  selectPayoutAccount: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("@/lib/orpc/orpc", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  const orpc = {
    claims: {
      listPayoutAccounts: mocks.listPayoutAccounts,
      getDraft: mocks.getDraft,
      createPayoutAccount: mocks.createPayoutAccount,
      selectPayoutAccount: mocks.selectPayoutAccount,
    },
  };
  return { orpc, orpcQuery: createTanstackQueryUtils(orpc) };
});

vi.mock("@/features/organizations/organization-switch", () => ({
  useReadyOrganizationContext: () => mocks.context,
  useOrganizationSwitchBlocked: () => false,
}));

vi.mock("@/features/shell/components/notifications", () => ({
  useNotifications: () => ({ show: mocks.notify }),
}));

const agent = createAgent();

const project = {
  id: "project",
  archived: false,
  relationship: "partner",
  partnership: { id: "partnership" },
} as unknown as Partner;

const accountA = {
  id: "acc-a",
  accountHolder: "Alpha Org",
  iban: "DE89370400440532013000",
  bic: "COBADEFFXXX",
};
const accountB = {
  id: "acc-b",
  accountHolder: "Beta Org",
  iban: "FR1420041010050500013M02606",
  bic: null,
};
const createdAccount = {
  id: "acc-c",
  accountHolder: "Partner Org",
  iban: "DE89370400440532013000",
  bic: "COBADEFFXXX",
};

function panelElement(client: QueryClient, archived: boolean) {
  return (
    <QueryClientProvider client={client}>
      <PayoutAccountsPanel
        project={archived ? ({ ...project, archived: true } as Partner) : project}
      />
    </QueryClientProvider>
  );
}

function renderPanel({ archived = false }: { archived?: boolean } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = renderWithMessages(panelElement(client, archived));
  return {
    client,
    view,
    rerender: () => view.rerender(panelElement(client, archived)),
  };
}

async function fillPayoutForm({
  accountHolder,
  iban,
  bic,
}: {
  accountHolder: string;
  iban: string;
  bic: string;
}) {
  const user = userEvent.setup();
  await user.clear(screen.getByTestId("payout-account-holder"));
  await user.type(screen.getByTestId("payout-account-holder"), accountHolder);
  await user.clear(screen.getByTestId("payout-account-iban"));
  await user.type(screen.getByTestId("payout-account-iban"), iban);
  await user.clear(screen.getByTestId("payout-account-bic"));
  if (bic) await user.type(screen.getByTestId("payout-account-bic"), bic);
  return user;
}

function selectUpdatesServer(accounts = [accountA, accountB]) {
  mocks.selectPayoutAccount.mockImplementation(
    async ({ payoutAccountId }: { payoutAccountId: string }) => {
      mocks.listPayoutAccounts.mockResolvedValue({
        accounts,
        selectedPayoutAccountId: payoutAccountId,
      });
      return { partnershipId: "partnership", payoutAccountId };
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { organizationId: "org-a", role: "owner", userId: "user" };
  mocks.listPayoutAccounts.mockResolvedValue({
    accounts: [accountA, accountB],
    selectedPayoutAccountId: accountA.id,
  });
  mocks.getDraft.mockResolvedValue(null);
  mocks.createPayoutAccount.mockResolvedValue(createdAccount);
  mocks.selectPayoutAccount.mockImplementation(
    async ({ payoutAccountId }: { payoutAccountId: string }) => ({
      partnershipId: "partnership",
      payoutAccountId,
    }),
  );
});

describe("PayoutAccountDetails", () => {
  it("shows the account holder, IBAN and BIC", () => {
    renderWithMessages(<PayoutAccountDetails account={accountA} />);
    expect(screen.getByTestId("payout-account-holder")).toHaveAttribute(
      "data-account-holder",
      accountA.accountHolder,
    );
    expect(screen.getByTestId("payout-account-iban")).toHaveAttribute(
      "data-account-iban",
      accountA.iban,
    );
    expect(screen.getByTestId("payout-account-bic")).toHaveAttribute(
      "data-account-bic",
      accountA.bic,
    );
  });
});

describe("PayoutAccountSelector", () => {
  it("exposes the checked account and ignores changes while read-only", async () => {
    const onSelect = vi.fn();
    renderWithMessages(
      <PayoutAccountSelector
        accounts={[accountA, accountB]}
        selectedId={accountA.id}
        label="Payout"
        readOnly
        onSelect={onSelect}
      />,
    );
    expect(
      await screen.findByTestId("payout-account-radio-acc-a"),
    ).toHaveAttribute("aria-checked", "true");
    const group = screen.getByTestId("payout-account-radio-group");
    expect(group).toHaveAttribute("aria-readonly", "true");
    await userEvent.click(screen.getByTestId("payout-account-radio-acc-b"));
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("PayoutAccountsPanel", () => {
  it("lists accounts with details and marks the current selection", async () => {
    renderPanel();

    const first = await screen.findByTestId("payout-account-acc-a");
    expect(first).toHaveAttribute("data-selected", "true");
    expect(first).toHaveAttribute("data-account-holder", accountA.accountHolder);
    expect(first).toHaveAttribute("data-account-iban", accountA.iban);
    expect(first).toHaveAttribute("data-account-bic", accountA.bic);
    expect(screen.getByTestId("payout-account-current-acc-a")).toBeVisible();
    expect(screen.getByTestId("payout-account-radio-acc-a")).toHaveAttribute(
      "aria-checked",
      "true",
    );

    const second = screen.getByTestId("payout-account-acc-b");
    expect(second).not.toHaveAttribute("data-selected");
    expect(second).toHaveAttribute("data-account-bic", "");
    expect(
      screen.queryByTestId("payout-account-current-acc-b"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("payout-accounts-none-selected"),
    ).not.toBeInTheDocument();
    expect(mocks.listPayoutAccounts).toHaveBeenCalledWith(
      { partnershipId: "partnership" },
      expect.anything(),
    );
  });

  it("distinguishes loading, empty and no-selection states", async () => {
    const pending = Promise.withResolvers<{
      accounts: (typeof accountA)[];
      selectedPayoutAccountId: string | null;
    }>();
    mocks.listPayoutAccounts.mockReturnValueOnce(pending.promise);
    const view = renderPanel();
    expect(screen.getByTestId("payout-accounts-skeleton")).toBeVisible();

    pending.resolve({ accounts: [], selectedPayoutAccountId: null });
    expect(await screen.findByTestId("payout-accounts-empty")).toBeVisible();
    expect(
      screen.queryByTestId("payout-account-selector"),
    ).not.toBeInTheDocument();

    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [accountA],
      selectedPayoutAccountId: null,
    });
    view.view.unmount();
    renderPanel();
    expect(
      await screen.findByTestId("payout-accounts-none-selected"),
    ).toBeVisible();
    expect(screen.queryByTestId("payout-accounts-empty")).not.toBeInTheDocument();
  });

  it("explains when the selected account is not in the list", async () => {
    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [accountA],
      selectedPayoutAccountId: "acc-missing",
    });
    renderPanel();

    expect(
      await screen.findByTestId("payout-accounts-selected-unavailable"),
    ).toBeVisible();
    expect(screen.getByTestId("payout-account-acc-a")).not.toHaveAttribute(
      "data-selected",
    );
  });

  it("fails closed when the Partnership is foreign or unknown", async () => {
    mocks.listPayoutAccounts.mockRejectedValueOnce(
      new ORPCError("NOT_FOUND", {
        data: { reason: "PROJECT_PARTNERSHIP_NOT_FOUND" },
      }),
    );
    renderPanel();

    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.queryByTestId("payout-accounts-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("payout-account-acc-a")).not.toBeInTheDocument();
    expect(screen.queryByTestId("payout-account-create")).not.toBeInTheDocument();
  });

  it("shows an error and retries the account list", async () => {
    mocks.listPayoutAccounts.mockRejectedValueOnce(new Error("unavailable"));
    renderPanel();

    const alert = await screen.findByRole("alert");
    expect(screen.queryByTestId("payout-accounts-panel")).not.toBeInTheDocument();
    expect(mocks.listPayoutAccounts).toHaveBeenCalledTimes(1);

    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [accountA],
      selectedPayoutAccountId: accountA.id,
    });
    await userEvent.click(within(alert).getByRole("button"));

    expect(await screen.findByTestId("payout-account-acc-a")).toBeVisible();
    expect(mocks.listPayoutAccounts).toHaveBeenCalledTimes(2);
  });

  it("validates with the shared schema, normalizes values and adds without selecting or creating a Claim", async () => {
    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [],
      selectedPayoutAccountId: null,
    });
    renderPanel();
    await screen.findByTestId("payout-accounts-empty");

    const submit = screen.getByTestId("payout-account-create");
    await userEvent.click(submit);
    await waitFor(() =>
      expect(screen.getByTestId("payout-account-holder-error")).toHaveAttribute(
        "data-error-key",
        "accountHolderRequired",
      ),
    );
    expect(screen.getByTestId("payout-account-iban-error")).toHaveAttribute(
      "data-error-key",
      "ibanInvalid",
    );
    expect(mocks.createPayoutAccount).not.toHaveBeenCalled();

    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [createdAccount],
      selectedPayoutAccountId: null,
    });
    const user = await fillPayoutForm({
      accountHolder: " Partner Org ",
      iban: "de89 3704 0044 0532 0130 00",
      bic: "cobadeffxxx",
    });
    await user.click(submit);
    await waitFor(() =>
      expect(mocks.createPayoutAccount).toHaveBeenCalledExactlyOnceWith(
        {
          partnershipId: "partnership",
          accountHolder: "Partner Org",
          iban: "DE89370400440532013000",
          bic: "COBADEFFXXX",
        },
        expect.anything(),
      ),
    );
    expect(await screen.findByTestId("payout-account-acc-c")).toBeVisible();
    expect(mocks.selectPayoutAccount).not.toHaveBeenCalled();
    expect(mocks.notify).toHaveBeenCalled();
    expect(screen.getByTestId("payout-account-holder")).toHaveValue("");
    expect(screen.getByTestId("payout-account-iban")).toHaveValue("");
    expect(screen.getByTestId("payout-account-bic")).toHaveValue("");
  });

  it("prevents double submission while creation is pending", async () => {
    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [],
      selectedPayoutAccountId: null,
    });
    const pending = Promise.withResolvers<typeof createdAccount>();
    mocks.createPayoutAccount.mockReturnValueOnce(pending.promise);
    renderPanel();
    await screen.findByTestId("payout-accounts-empty");
    const user = await fillPayoutForm({
      accountHolder: "Partner Org",
      iban: "DE89370400440532013000",
      bic: "",
    });
    const submit = screen.getByTestId("payout-account-create");
    await user.click(submit);
    await user.click(submit);
    await waitFor(() =>
      expect(mocks.createPayoutAccount).toHaveBeenCalledTimes(1),
    );
    expect(submit).toBeDisabled();
    expect(submit).toHaveAttribute("aria-busy", "true");

    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [createdAccount],
      selectedPayoutAccountId: null,
    });
    pending.resolve(createdAccount);
    expect(await screen.findByTestId("payout-account-acc-c")).toBeVisible();
  });

  it("maps server field issues to fields and keeps values after failure", async () => {
    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [],
      selectedPayoutAccountId: null,
    });
    mocks.createPayoutAccount.mockRejectedValueOnce(
      new ORPCError("BAD_REQUEST", {
        data: {
          reason: "INVALID_INPUT",
          issues: [{ id: "ibanInvalid", path: ["iban"], message: "ibanInvalid" }],
        },
      }),
    );
    renderPanel();
    await screen.findByTestId("payout-accounts-empty");
    const user = await fillPayoutForm({
      accountHolder: "Partner Org",
      iban: "DE89370400440532013000",
      bic: "",
    });
    await user.click(screen.getByTestId("payout-account-create"));

    await waitFor(() =>
      expect(screen.getByTestId("payout-account-iban-error")).toHaveAttribute(
        "data-error-key",
        "ibanInvalid",
      ),
    );
    expect(screen.getByTestId("payout-account-iban")).toHaveValue(
      "DE89370400440532013000",
    );
    expect(screen.getByTestId("payout-account-holder")).toHaveValue(
      "Partner Org",
    );
    expect(
      screen.queryByTestId("payout-account-form-error"),
    ).not.toBeInTheDocument();
  });

  it("shows a safe form error and keeps values on a non-field failure", async () => {
    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [],
      selectedPayoutAccountId: null,
    });
    mocks.createPayoutAccount.mockRejectedValueOnce(
      new ORPCError("INTERNAL_SERVER_ERROR"),
    );
    renderPanel();
    await screen.findByTestId("payout-accounts-empty");
    const user = await fillPayoutForm({
      accountHolder: "Partner Org",
      iban: "DE89370400440532013000",
      bic: "",
    });
    await user.click(screen.getByTestId("payout-account-create"));

    expect(
      await screen.findByTestId("payout-account-form-error"),
    ).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("payout-account-holder")).toHaveValue(
      "Partner Org",
    );
  });

  it("selects an account through the procedure and updates the marked selection", async () => {
    selectUpdatesServer();
    const user = userEvent.setup();
    renderPanel();
    await screen.findByTestId("payout-account-acc-a");
    await user.click(screen.getByTestId("payout-account-radio-acc-b"));

    await waitFor(() =>
      expect(mocks.selectPayoutAccount).toHaveBeenCalledExactlyOnceWith(
        {
          partnershipId: "partnership",
          payoutAccountId: "acc-b",
        },
        expect.anything(),
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId("payout-account-acc-b")).toHaveAttribute(
        "data-selected",
        "true",
      ),
    );
    expect(screen.getByTestId("payout-account-acc-a")).not.toHaveAttribute(
      "data-selected",
    );
    expect(screen.getByTestId("payout-account-current-acc-b")).toBeVisible();
    expect(mocks.createPayoutAccount).not.toHaveBeenCalled();
  });

  it("labels the radio choices and moves the selection with the keyboard", async () => {
    selectUpdatesServer();
    const user = userEvent.setup();
    renderPanel();
    const radioA = await screen.findByTestId("payout-account-radio-acc-a");
    expect(radioA).toHaveRole("radio");
    expect(radioA).toHaveAccessibleName(accountA.accountHolder);
    expect(radioA).toHaveAttribute("aria-checked", "true");
    radioA.focus();
    await user.keyboard("{ArrowDown}");

    await waitFor(() =>
      expect(mocks.selectPayoutAccount).toHaveBeenCalledExactlyOnceWith(
        {
          partnershipId: "partnership",
          payoutAccountId: accountB.id,
        },
        expect.anything(),
      ),
    );
  });

  it("labels the form fields and associates their validation errors", async () => {
    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [],
      selectedPayoutAccountId: null,
    });
    renderPanel();
    await screen.findByTestId("payout-accounts-empty");

    for (const testId of [
      "payout-account-holder",
      "payout-account-iban",
      "payout-account-bic",
    ]) {
      const input = screen.getByTestId<HTMLInputElement>(testId);
      expect(input).toHaveAccessibleName();
      expect(input.labels).toHaveLength(1);
      expect(input.labels?.[0].htmlFor).toBe(testId);
    }

    await userEvent.click(screen.getByTestId("payout-account-create"));
    const holder = screen.getByTestId<HTMLInputElement>("payout-account-holder");
    await waitFor(() => expect(holder).toHaveAttribute("aria-invalid", "true"));
    const error = screen.getByTestId("payout-account-holder-error");
    expect(error).toHaveRole("alert");
    expect(error).toHaveAttribute("data-error-key", "accountHolderRequired");
    expect(holder).toHaveAttribute("aria-describedby", error.id);
  });

  it("keeps the previous selection and reflects the lock when the server refuses selection", async () => {
    mocks.getDraft
      .mockResolvedValueOnce({
        id: "claim",
        partnershipId: "partnership",
        status: "in_preparation",
      })
      .mockResolvedValue({
        id: "claim",
        partnershipId: "partnership",
        status: "submitted",
      });
    mocks.selectPayoutAccount.mockRejectedValueOnce(
      new ORPCError("CONFLICT", {
        data: { reason: "PAYOUT_SELECTION_LOCKED" },
      }),
    );
    const user = userEvent.setup();
    renderPanel();
    await screen.findByTestId("payout-account-acc-a");
    await user.click(screen.getByTestId("payout-account-radio-acc-b"));

    const refusal = await screen.findByTestId("payout-selection-error");
    expect(refusal).toHaveAttribute("role", "alert");
    expect(refusal).toHaveAttribute("data-error-key", "PAYOUT_SELECTION_LOCKED");
    expect(screen.getByTestId("payout-account-acc-a")).toHaveAttribute(
      "data-selected",
      "true",
    );
    expect(screen.getByTestId("payout-account-acc-b")).not.toHaveAttribute(
      "data-selected",
    );
    expect(await screen.findByTestId("payout-selection-locked")).toBeVisible();
    expect(screen.getByTestId("payout-account-radio-group")).toHaveAttribute(
      "aria-readonly",
      "true",
    );
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("reflects the shared Claim lock while keeping creation available", async () => {
    mocks.getDraft.mockResolvedValue({
      id: "claim",
      partnershipId: "partnership",
      status: "submitted",
    });
    const user = userEvent.setup();
    renderPanel();

    await screen.findByTestId("payout-accounts-panel");
    const lock = screen.getByTestId("payout-selection-locked");
    expect(lock).toBeVisible();
    expect(lock).toHaveAttribute("aria-live", "polite");
    const group = screen.getByTestId("payout-account-radio-group");
    expect(group).toHaveAttribute("aria-readonly", "true");
    expect(group).toHaveAttribute("aria-describedby", lock.id);
    await user.click(screen.getByTestId("payout-account-radio-acc-b"));
    expect(mocks.selectPayoutAccount).not.toHaveBeenCalled();
    expect(screen.getByTestId("payout-account-acc-a")).toHaveAttribute(
      "data-selected",
      "true",
    );
    expect(screen.getByTestId("payout-account-create")).toBeEnabled();
  });

  it("treats an archived Project as read-only and withholds account creation", async () => {
    const user = userEvent.setup();
    renderPanel({ archived: true });

    const lock = await screen.findByTestId("payout-selection-locked");
    expect(lock).toHaveAttribute("data-reason", "archived");
    expect(screen.getByTestId("payout-accounts-panel")).toBeVisible();
    const group = screen.getByTestId("payout-account-radio-group");
    expect(group).toHaveAttribute("aria-readonly", "true");
    expect(group).toHaveAttribute("aria-describedby", lock.id);
    await user.click(screen.getByTestId("payout-account-radio-acc-b"));
    expect(mocks.selectPayoutAccount).not.toHaveBeenCalled();
    expect(screen.getByTestId("payout-account-acc-a")).toHaveAttribute(
      "data-selected",
      "true",
    );
    expect(screen.queryByTestId("payout-account-form")).not.toBeInTheDocument();
    expect(screen.queryByTestId("payout-account-create")).not.toBeInTheDocument();
  });

  it("clears accounts, selection, form values and errors after an Organization switch", async () => {
    const { client, view } = renderPanel();
    await screen.findByTestId("payout-account-acc-a");
    const user = userEvent.setup();
    await user.type(screen.getByTestId("payout-account-holder"), "x");
    await user.click(screen.getByTestId("payout-account-create"));
    await waitFor(() =>
      expect(screen.getByTestId("payout-account-iban-error")).toBeVisible(),
    );
    expect(screen.getByTestId("payout-account-holder")).toHaveValue("x");

    mocks.context = { organizationId: "org-b", role: "owner", userId: "user" };
    mocks.listPayoutAccounts.mockResolvedValue({
      accounts: [accountB],
      selectedPayoutAccountId: accountB.id,
    });
    view.rerender(panelElement(client, false));

    expect(await screen.findByTestId("payout-account-acc-b")).toBeVisible();
    expect(screen.queryByTestId("payout-account-acc-a")).not.toBeInTheDocument();
    expect(screen.getByTestId("payout-account-acc-b")).toHaveAttribute(
      "data-selected",
      "true",
    );
    expect(screen.getByTestId("payout-account-holder")).toHaveValue("");
    expect(
      screen.queryByTestId("payout-account-iban-error"),
    ).not.toBeInTheDocument();
    expect(mocks.listPayoutAccounts).toHaveBeenCalledTimes(2);
  });

  it("exposes named controls to an agent and selects through the radio group", async () => {
    selectUpdatesServer();
    renderPanel();
    await screen.findByTestId("payout-account-acc-a");
    const entries = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");
    for (const entry of entries) expect(entry.label).toBeTruthy();
    const radio = entries.find((entry) => entry.component === "radio");
    if (!radio) throw new Error("Missing payout account radio group");
    expect(radio.items?.map((item) => item.label)).toEqual([
      accountA.accountHolder,
      accountB.accountHolder,
    ]);
    const result = await agent.act({
      steps: [{ ref: radio.ref, action: "setValue", args: [accountB.id] }],
    });
    expect(result.ok).toBe(true);
    await waitFor(() =>
      expect(mocks.selectPayoutAccount).toHaveBeenCalledExactlyOnceWith(
        {
          partnershipId: "partnership",
          payoutAccountId: accountB.id,
        },
        expect.anything(),
      ),
    );
  });
});
