import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  payoutAccountsQueryOptions,
  useCreatePayoutAccount,
  useSelectPayoutAccount,
} from "@/features/claims/components/spa/use-payout-accounts";
import { orpcQuery } from "@/lib/orpc/orpc";

const mocks = vi.hoisted(() => ({
  listPayoutAccounts: vi.fn(),
  createPayoutAccount: vi.fn(),
  selectPayoutAccount: vi.fn(),
}));

vi.mock("@/lib/orpc/orpc", async () => {
  const { createTanstackQueryUtils } = await import("@orpc/tanstack-query");
  const orpc = {
    claims: {
      listPayoutAccounts: mocks.listPayoutAccounts,
      createPayoutAccount: mocks.createPayoutAccount,
      selectPayoutAccount: mocks.selectPayoutAccount,
    },
  };
  return { orpc, orpcQuery: createTanstackQueryUtils(orpc) };
});

const partnershipId = "partnership";
const organizationId = "org-a";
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

function setup() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  const invalidateQueries = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, invalidateQueries, wrapper };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("payout account mutations", () => {
  it("appends the created account and invalidates the unsuffixed list prefix", async () => {
    mocks.createPayoutAccount.mockResolvedValue(createdAccount);
    const { client, invalidateQueries, wrapper } = setup();
    const queryKey = payoutAccountsQueryOptions(
      partnershipId,
      organizationId,
    ).queryKey;
    client.setQueryData(queryKey, {
      accounts: [accountA],
      selectedPayoutAccountId: accountA.id,
    });
    const { result } = renderHook(
      () => useCreatePayoutAccount(partnershipId, organizationId),
      { wrapper },
    );

    await result.current.mutateAsync({
      partnershipId,
      accountHolder: createdAccount.accountHolder,
      iban: createdAccount.iban,
      bic: createdAccount.bic,
    });

    expect(invalidateQueries).toHaveBeenCalledExactlyOnceWith({
      queryKey: orpcQuery.claims.listPayoutAccounts.queryKey({
        input: { partnershipId },
      }),
    });
    expect(client.getQueryData(queryKey)).toEqual({
      accounts: [accountA, createdAccount],
      selectedPayoutAccountId: accountA.id,
    });
  });

  it("updates the selected account and invalidates the unsuffixed list prefix", async () => {
    mocks.selectPayoutAccount.mockResolvedValue({
      partnershipId,
      payoutAccountId: accountB.id,
    });
    const { client, invalidateQueries, wrapper } = setup();
    const queryKey = payoutAccountsQueryOptions(
      partnershipId,
      organizationId,
    ).queryKey;
    client.setQueryData(queryKey, {
      accounts: [accountA, accountB],
      selectedPayoutAccountId: accountA.id,
    });
    const { result } = renderHook(
      () => useSelectPayoutAccount(partnershipId, organizationId),
      { wrapper },
    );

    await result.current.mutateAsync({
      partnershipId,
      payoutAccountId: accountB.id,
    });

    expect(invalidateQueries).toHaveBeenCalledExactlyOnceWith({
      queryKey: orpcQuery.claims.listPayoutAccounts.queryKey({
        input: { partnershipId },
      }),
    });
    expect(client.getQueryData(queryKey)).toEqual({
      accounts: [accountA, accountB],
      selectedPayoutAccountId: accountB.id,
    });
  });
});
