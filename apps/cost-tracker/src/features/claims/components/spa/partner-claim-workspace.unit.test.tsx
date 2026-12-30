import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { PartnerClaimWorkspace } from "@/features/claims/components/spa/partner-claim-workspace";
import type {
  ClaimCost,
  ClaimJourney,
  ClaimProofDocument,
  ClaimRelevantParticipation,
  ClaimStatus,
  PartnerClaim,
  PartnerClaimHistory,
  PartnerClaimPreview,
} from "@/features/claims/types";
import type { Partner } from "@/features/participations/components/spa/workspace-data";
import {
  createSafeFieldIssue,
  type SafeFieldIssue,
} from "@/lib/orpc/error-contract";

const mocks = vi.hoisted(() => ({
  permitted: true,
  projectArchived: false,
  peopleRefetch: null as null | (() => Promise<unknown>),
  draft: null as PartnerClaim,
  accounts: [
    { id: "account", accountHolder: "Partner", iban: "DE123", bic: null },
  ],
  selected: null as string | null,
  participants: [] as ClaimRelevantParticipation[],
  journeys: [] as ClaimJourney[],
  peopleQueryGate: null as Promise<void> | null,
  costs: [] as ClaimCost[],
  documents: [] as ClaimProofDocument[],
  history: [] as PartnerClaimHistory,
  preview: null as PartnerClaimPreview,
  notify: vi.fn(),
  saveDraft: vi.fn(),
  selectAccount: vi.fn(),
  createAccount: vi.fn(),
  submit: vi.fn(),
  saveJourney: vi.fn(),
  updateJourney: vi.fn(),
  saveCost: vi.fn(),
  linkDocument: vi.fn(),
}));

vi.mock(
  "@/features/participant-onboarding/hooks/use-participant-entry-access",
  () => ({
    useParticipantEntryAccess: () => ({ permitted: mocks.permitted }),
  }),
);

vi.mock("@/features/shell/components/notifications", () => ({
  useNotifications: () => ({ show: mocks.notify }),
}));

vi.mock("@/lib/orpc/orpc", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/orpc/orpc")>();
  function query<T extends { queryOptions: (options: never) => object }>(
    source: T,
    getData: () => unknown,
  ) {
    return {
      ...source,
      queryOptions: (options: never) => ({
        ...source.queryOptions(options),
        queryFn: getData,
      }),
    };
  }
  return {
    ...original,
    orpc: {
      claims: {
        saveDraft: mocks.saveDraft,
        submit: mocks.submit,
        selectPayoutAccount: mocks.selectAccount,
        createPayoutAccount: mocks.createAccount,
      },
      journeys: { save: mocks.saveJourney, update: mocks.updateJourney },
      costs: { save: mocks.saveCost, linkDocument: mocks.linkDocument },
    },
    orpcQuery: {
      ...original.orpcQuery,
      claims: {
        ...original.orpcQuery.claims,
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
        getDraft: query(original.orpcQuery.claims.getDraft, () => mocks.draft),
        getHistory: query(
          original.orpcQuery.claims.getHistory,
          () => mocks.history,
        ),
        previewSubmission: query(
          original.orpcQuery.claims.previewSubmission,
          () => mocks.preview,
        ),
        listPayoutAccounts: query(
          original.orpcQuery.claims.listPayoutAccounts,
          () => ({
            accounts: mocks.accounts,
            selectedPayoutAccountId: mocks.selected,
          }),
        ),
      },
      participations: {
        ...original.orpcQuery.participations,
        listForClaim: query(
          original.orpcQuery.participations.listForClaim,
          async () => {
            if (mocks.peopleQueryGate) await mocks.peopleQueryGate;
            return mocks.peopleRefetch?.() ?? peopleResponse();
          },
        ),
      },
      journeys: {
        ...original.orpcQuery.journeys,
        list: query(original.orpcQuery.journeys.list, () => mocks.journeys),
      },
      costs: {
        ...original.orpcQuery.costs,
        list: query(original.orpcQuery.costs.list, () => ({
          entries: mocks.costs,
          coveredProjectParticipantIds: [],
        })),
      },
      documents: {
        ...original.orpcQuery.documents,
        list: query(original.orpcQuery.documents.list, () => mocks.documents),
      },
      projects: {
        get: { key: () => ["projects", "get"] },
        listPartner: { key: () => ["projects", "listPartner"] },
      },
    },
  };
});

const checklistKeys = [
  "payoutAccount",
  "entries",
  "entryDetails",
  "proofDocuments",
  "participations",
  "journeys",
  "fundingRules",
] as const;

function draft(status: ClaimStatus | null, amount = "120.00"): PartnerClaim {
  return status
    ? {
        id: "claim",
        partnershipId: "own",
        status,
        reimbursementAmountEur: amount,
      }
    : null;
}

function preview({
  failed = {},
  amount = "120.00",
}: {
  failed?: Partial<Record<(typeof checklistKeys)[number], SafeFieldIssue[]>>;
  amount?: string | null;
} = {}): NonNullable<PartnerClaimPreview> {
  return {
    items: checklistKeys.map((key) => ({
      key,
      passed: !failed[key],
      gaps: failed[key] ?? [],
    })),
    calculatedReimbursementEur: amount,
  };
}

function person(id: string, displayName: string): ClaimRelevantParticipation {
  return {
    id,
    displayName,
    projectId: "project",
    representedOrganizationId: "partner",
    email: null,
    userId: null,
    country: null,
  };
}

const project = {
  id: "project",
  name: "Workshop",
  relationship: "partner",
  archived: false,
  partnership: {
    id: "own",
    claimStatus: null,
    assignedAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
  },
} as unknown as Partner;

function peopleResponse() {
  return {
    projectId: "project",
    projectName: "Workshop",
    projectArchived: mocks.projectArchived,
    organizationNames: { host: "Hosting Org", partner: "Partner Org" },
    participations: mocks.participants,
    entryContext: {
      userId: "user",
      partnerOrganizationId: "partner",
      hostOrganizationId: "host",
      assignedCoordinator: true,
    },
  };
}

function revalidateRestoredPage() {
  const event = new Event("pageshow");
  Object.defineProperty(event, "persisted", { value: true });
  window.dispatchEvent(event);
}

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    client,
    ...renderWithMessages(
      <QueryClientProvider client={client}>
        <PartnerClaimWorkspace project={project} />
      </QueryClientProvider>,
    ),
  };
}

async function openJourneyEditor() {
  const user = userEvent.setup();
  mocks.draft = draft("in_preparation");
  mocks.preview = preview();
  mocks.journeys = [
    {
      id: "journey",
      projectParticipantId: "person",
      origin: "Berlin",
      destination: "Riga",
      tripType: "one-way",
      erasmusDistanceKm: "800.00",
    },
  ];
  const view = mount();
  await user.click(await screen.findByTestId("partner-journey-edit-person"));
  const origin = screen.getByTestId("partner-journey-person-origin");
  await user.clear(origin);
  await user.type(origin, "Hamburg");
  return { ...view, origin };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.permitted = true;
  mocks.projectArchived = false;
  mocks.peopleRefetch = null;
  mocks.draft = null;
  mocks.accounts = [
    { id: "account", accountHolder: "Partner", iban: "DE123", bic: null },
  ];
  mocks.selected = null;
  mocks.participants = [person("person", "Robin"), person("person2", "Alex")];
  mocks.journeys = [];
  mocks.peopleQueryGate = null;
  mocks.costs = [];
  mocks.documents = [];
  mocks.history = [];
  mocks.preview = preview({ amount: null });
  mocks.saveDraft.mockReset().mockImplementation(async () => {
    mocks.draft = draft("in_preparation", "120.00");
    mocks.preview = preview();
    return mocks.draft;
  });
  mocks.selectAccount.mockReset().mockImplementation(async (input) => {
    mocks.selected = input.payoutAccountId;
    return input;
  });
  mocks.createAccount.mockReset();
  mocks.submit.mockReset().mockImplementation(async () => {
    mocks.draft = draft("submitted", "120.00");
    mocks.preview = null;
    mocks.history = [
      ...mocks.history,
      {
        eventType: "resubmitted",
        actorUserId: "user",
        occurredAt: new Date("2026-12-30T05:00:00Z"),
        reason: null,
      },
    ];
    return {
      id: "claim",
      status: "submitted",
      reimbursementAmountEur: "120.00",
    };
  });
  mocks.saveJourney.mockReset();
  mocks.updateJourney.mockReset();
  mocks.saveCost.mockReset();
  mocks.linkDocument.mockReset();
});

describe("Partner Claim workspace", () => {
  it("shows the no-draft state without writes and creates on first explicit save", async () => {
    const user = userEvent.setup();
    mocks.selected = "account";
    mount();
    expect(await screen.findByTestId("partner-claim-workspace")).toHaveAttribute(
      "data-claim-status",
      "none",
    );
    expect(screen.getByTestId("partner-claim-no-draft")).toBeVisible();
    expect(screen.getByTestId("partner-claim-participants")).toBeVisible();
    expect(screen.getByTestId("partner-claim-journeys")).toBeVisible();
    expect(screen.getByTestId("partner-claim-payout")).toBeVisible();
    expect(screen.queryByTestId("partner-claim-costs")).not.toBeInTheDocument();
    expect(screen.queryByTestId("partner-claim-proofs")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-claim-submission"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("claim-create")).not.toBeInTheDocument();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
    expect(mocks.createAccount).not.toHaveBeenCalled();
    expect(mocks.selectAccount).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("partner-claim-save"));

    await waitFor(() =>
      expect(screen.getByTestId("partner-claim-workspace")).toHaveAttribute(
        "data-claim-status",
        "in_preparation",
      ),
    );
    expect(mocks.saveDraft).toHaveBeenCalledExactlyOnceWith({
      partnershipId: "own",
    });
    expect(screen.getByTestId("partner-claim-costs")).toBeVisible();
    expect(screen.getByTestId("partner-claim-proofs")).toBeVisible();
    expect(screen.getByTestId("partner-claim-submission")).toBeVisible();
    expect(
      screen.queryByTestId("partner-claim-no-draft"),
    ).not.toBeInTheDocument();
  });

  it("keeps submitted claims read-only with a locked explanation", async () => {
    mocks.draft = draft("submitted");
    mocks.journeys = [
      {
        id: "journey",
        projectParticipantId: "person",
        origin: "Berlin",
        destination: "Riga",
        tripType: "one-way",
        erasmusDistanceKm: "800.00",
      },
    ];
    mocks.costs = [
      {
        id: "cost",
        transportProfile: "train",
        amountEur: "120.00",
        allocationMethod: "equal",
        allocations: [
          {
            projectParticipantId: "person",
            percentage: null,
            amountEur: "120.00",
          },
        ],
        proofDocumentIds: [],
      },
    ];
    mocks.history = [
      {
        eventType: "submitted",
        actorUserId: "user",
        occurredAt: new Date("2026-12-29T10:00:00Z"),
        reason: null,
      },
    ];
    mount();

    expect(await screen.findByTestId("partner-claim-locked")).toBeVisible();
    expect(screen.getByTestId("payout-account-radio-account")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.queryByTestId("partner-claim-save")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-claim-submission"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-claim-proof-upload"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-cost-edit-cost"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-journey-edit-person"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("claim-history")).toBeVisible();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
  });

  it("reopens correction_requested, shows the reason and resubmits to locked submitted", async () => {
    const user = userEvent.setup();
    mocks.draft = draft("correction_requested");
    mocks.history = [
      {
        eventType: "correction_requested",
        actorUserId: "host",
        occurredAt: new Date("2026-12-29T12:00:00Z"),
        reason: "Please attach the missing hotel receipt.",
      },
    ];
    mocks.preview = preview();
    mount();

    const correction = await screen.findByTestId("partner-claim-correction");
    expect(correction).toBeVisible();
    expect(screen.getByTestId("partner-claim-correction-reason")).toHaveAttribute(
      "data-reason",
      "Please attach the missing hotel receipt.",
    );
    const submit = screen.getByTestId("partner-claim-submit");
    expect(submit).toBeEnabled();

    await user.click(submit);
    await user.click(await screen.findByTestId("partner-claim-submit-cancel"));
    await waitFor(() => expect(submit).toHaveFocus());
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(screen.getByTestId("partner-claim-correction-reason")).toBeVisible();

    await user.click(submit);
    expect(
      await screen.findByTestId("partner-claim-submit-confirm"),
    ).toBeEnabled();
    await user.click(screen.getByTestId("partner-claim-submit-confirm"));

    await waitFor(() =>
      expect(screen.getByTestId("partner-claim-workspace")).toHaveAttribute(
        "data-claim-status",
        "submitted",
      ),
    );
    expect(mocks.submit).toHaveBeenCalledExactlyOnceWith({
      partnershipId: "own",
    });
    expect(screen.getByTestId("partner-claim-locked")).toBeVisible();
    expect(
      screen.queryByTestId("partner-claim-correction"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("partner-claim-submit")).not.toBeInTheDocument();
    const heading = screen.getByTestId("partner-claim-status-heading");
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("keeps submission confirmation mounted and disables actions while participants revalidate", async () => {
    const user = userEvent.setup();
    mocks.draft = draft("in_preparation");
    mocks.preview = preview();
    mount();

    await screen.findByTestId("partner-claim-submission");
    await user.click(screen.getByTestId("partner-claim-submit"));
    const confirm = await screen.findByTestId("partner-claim-submit-confirm");
    expect(confirm).toBeEnabled();

    let resolvePeople!: (value: unknown) => void;
    mocks.peopleRefetch = () =>
      new Promise((resolve) => {
        resolvePeople = resolve;
      });
    revalidateRestoredPage();

    await waitFor(() =>
      expect(screen.getByTestId("partner-claim-submit-confirm")).toBeDisabled(),
    );
    expect(screen.getByTestId("partner-claim-submission")).toBeVisible();

    resolvePeople(peopleResponse());
    await waitFor(() =>
      expect(screen.getByTestId("partner-claim-submit-confirm")).toBeEnabled(),
    );
    expect(screen.getByTestId("partner-claim-submission")).toBeVisible();
  });

  it("disables editing for archived Projects even when the Claim is editable", async () => {
    mocks.projectArchived = true;
    mocks.draft = draft("in_preparation");
    mocks.preview = preview();
    mount();

    expect(await screen.findByTestId("partner-claim-archived")).toBeVisible();
    expect(screen.getByTestId("payout-account-radio-account")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.queryByTestId("partner-claim-save")).not.toBeInTheDocument();
    expect(screen.queryByTestId("payout-account-create")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-claim-proof-upload"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-claim-submission"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-cost-edit-cost"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-journey-edit-person"),
    ).not.toBeInTheDocument();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
  });

  it("offers no writes when participant access is not permitted", async () => {
    mocks.permitted = false;
    mocks.draft = draft("in_preparation");
    mocks.preview = preview();
    mount();

    expect(await screen.findByTestId("partner-claim-workspace")).toBeVisible();
    expect(screen.getByTestId("payout-account-radio-account")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.queryByTestId("partner-claim-save")).not.toBeInTheDocument();
    expect(screen.queryByTestId("payout-account-create")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-claim-proof-upload"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-claim-submission"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-cost-edit-cost"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-journey-edit-person"),
    ).not.toBeInTheDocument();
  });

  it("keeps an open Journey editor and unsaved input through a participant refetch", async () => {
    const { client, origin } = await openJourneyEditor();
    expect(origin).toHaveValue("Hamburg");

    const gate = Promise.withResolvers<void>();
    mocks.peopleQueryGate = gate.promise;
    await act(async () => {
      void client.invalidateQueries();
    });

    await waitFor(() =>
      expect(screen.getByTestId("partner-journey-person-origin")).toBeDisabled(),
    );
    expect(screen.getByTestId("partner-journey-person-origin")).toBe(origin);
    expect(screen.getByTestId("partner-journey-person-origin")).toHaveValue(
      "Hamburg",
    );
    expect(
      screen.getByTestId("partner-journey-person-destination"),
    ).toBeDisabled();
    expect(screen.getByTestId("partner-journey-person-trip-type")).toBeDisabled();
    expect(screen.getByTestId("partner-journey-person-distance")).toBeDisabled();
    expect(screen.getByTestId("partner-journey-person-save")).toBeDisabled();

    gate.resolve();
    await waitFor(() =>
      expect(screen.getByTestId("partner-journey-person-origin")).toBeEnabled(),
    );
    expect(screen.getByTestId("partner-journey-person-origin")).toHaveValue(
      "Hamburg",
    );
    expect(screen.getByTestId("partner-journey-person-save")).toBeEnabled();
  });

  it("unmounts an open Journey editor when the Claim locks", async () => {
    const { client } = await openJourneyEditor();
    mocks.draft = draft("submitted");
    mocks.preview = null;

    await act(async () => {
      await client.invalidateQueries();
    });

    expect(await screen.findByTestId("partner-claim-locked")).toBeVisible();
    expect(
      screen.queryByTestId("partner-journey-person-origin"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("partner-journey-edit-person"),
    ).not.toBeInTheDocument();
  });

  it("unmounts an open Journey editor when participant access is lost", async () => {
    const { client } = await openJourneyEditor();
    mocks.permitted = false;

    await act(async () => {
      await client.invalidateQueries();
    });

    await waitFor(() =>
      expect(
        screen.queryByTestId("partner-journey-person-origin"),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByTestId("partner-journey-edit-person"),
    ).not.toBeInTheDocument();
  });

  it("points every failed checklist item at an existing workspace section", async () => {
    mocks.draft = draft("in_preparation");
    mocks.costs = [
      {
        id: "cost",
        transportProfile: "train",
        amountEur: "120.00",
        allocationMethod: "equal",
        allocations: [
          {
            projectParticipantId: "person",
            percentage: null,
            amountEur: "120.00",
          },
        ],
        proofDocumentIds: [],
      },
    ];
    mocks.preview = preview({
      amount: null,
      failed: {
        payoutAccount: [
          createSafeFieldIssue("payoutAccountRequired", ["payoutAccount"]),
        ],
        entries: [createSafeFieldIssue("entryRequired", ["entries"])],
        entryDetails: [
          createSafeFieldIssue("allocationRequired", [
            "entries",
            "cost",
            "allocations",
          ]),
        ],
        proofDocuments: [
          createSafeFieldIssue("proofDocumentRequired", [
            "entries",
            "cost",
            "proofDocuments",
          ]),
        ],
        participations: [
          createSafeFieldIssue("journeyRequired", [
            "participations",
            "person",
            "journey",
          ]),
        ],
        fundingRules: [
          createSafeFieldIssue("fundingRulesRequired", ["fundingRules"]),
        ],
      },
    });
    mount();

    await screen.findByTestId("partner-claim-workspace");
    const targets: [string, string][] = [
      ["payoutAccount", "claim-payout"],
      ["entries", "claim-costs"],
      ["entries-cost-allocations", "cost-cost"],
      ["entries-cost-proofDocuments", "proof-cost"],
      ["participations-person-journey", "journey-gap-person"],
      ["fundingRules", "claim-journeys"],
    ];
    for (const [gap, target] of targets) {
      const link = screen.getByTestId(`partner-submission-gap-${gap}`);
      expect(link).toHaveAttribute("href", `#${target}`);
      expect(document.getElementById(target)).toBeInTheDocument();
    }
    expect(screen.getByTestId("partner-claim-estimated-amount")).toHaveAttribute(
      "data-state",
      "unavailable",
    );
  });
});
