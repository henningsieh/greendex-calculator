// @vitest-environment node

import { PassThrough } from "node:stream";

import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { Suspense } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

import { messages } from "@/__tests__/i18n";

vi.mock("@greendex/i18n/server", async () => ({
  getTranslations: (await import("@/__tests__/i18n")).getTranslations,
}));

vi.mock("@/features/organizations/organization-switch", () => ({
  useReadyOrganizationContext: mocks.ready,
}));
vi.mock("@/lib/orpc/client.server", () => ({}));
vi.mock("@/lib/i18n/routing", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
  connection: () => Promise.resolve(),
}));
const mocks = vi.hoisted(() => ({
  membership: vi.fn().mockResolvedValue(true),
  query: vi.fn(),
  listHostedOptions: vi.fn(),
  listOrganizationOptions: vi.fn().mockResolvedValue([]),
  requireSession: vi
    .fn()
    .mockResolvedValue({ session: { activeOrganizationId: null } }),
  canViewPartnerNetwork: vi.fn().mockResolvedValue(true),
  permissions: vi.fn().mockResolvedValue(false),
  session: vi.fn().mockResolvedValue(null),
  ready: vi.fn().mockReturnValue(null),
  realActions: false,
}));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useSuspenseQueries: () => [{ data: [] }, { data: [] }],
}));
vi.mock(
  "@/features/partnerships/components/project-partnership-assigner",
  () => ({
    AssignOrganizationDialog: () => null,
  }),
);
vi.mock("@/lib/session", () => ({
  hasOrganizationMembership: mocks.membership,
  getSession: mocks.session,
  requireActiveOrganization: vi
    .fn()
    .mockResolvedValue({ organization: { name: "Host Organization" } }),
  requireSession: mocks.requireSession,
}));
vi.mock("@/features/organizations/access", () => ({
  canViewPartnerNetwork: mocks.canViewPartnerNetwork,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/orpc/middleware", () => ({
  hasCostTrackerPermissions: mocks.permissions,
}));
vi.mock("@/lib/orpc/orpc", () => {
  const queryOptions = ({ input }: { input?: unknown } = {}) => ({ input });
  return {
    orpc: {
      projects: { listHostedOptions: mocks.listHostedOptions },
      organizations: { listOptions: mocks.listOrganizationOptions },
    },
    orpcQuery: {
      claims: Object.fromEntries(
        [
          "getDraft",
          "getHistory",
          "previewSubmission",
          "listPayoutAccounts",
          "getReviewDetails",
          "reviewerAccess",
          "listReviewQueue",
        ].map((name) => [
          name,
          {
            queryOptions: (options: { input?: unknown }) => ({
              ...queryOptions(options),
              queryKey: ["claims", name],
            }),
          },
        ]),
      ),
      participations: {
        get: { queryOptions },
        listPartnership: { queryOptions },
        listForClaim: { queryOptions },
        listHostedReport: { queryOptions },
      },
      journeys: { list: { queryOptions } },
      costs: { list: { queryOptions } },
      documents: { list: { queryOptions } },
      projects: {
        get: { queryOptions },
        searchHosted: { queryOptions },
        listHostedOptions: {
          queryOptions: () => ({ queryKey: ["hosted-options"] }),
        },
      },
      organizations: {
        listOptions: {
          queryOptions: () => ({ queryKey: ["organization-options"] }),
        },
      },
      projectPartnerships: {
        getScope: { queryOptions },
        list: { queryOptions: () => ({ queryKey: ["partnership-list"] }) },
      },
    },
  };
});
vi.mock("@/lib/tanstack-react-query/hydration", () => ({
  getQueryClient: () => ({ query: mocks.query }),
  HydrateClient: ({ children }: { children: React.ReactNode }) => children,
  swallowPrefetchError: vi.fn(),
}));
vi.mock("@/components/query-data-error-boundary", () => ({
  ProjectDataErrorBoundary: ({ children }: { children: React.ReactNode }) =>
    children,
}));
vi.mock(
  "@/features/participant-onboarding/components/participant-onboarding",
  () => ({
    ParticipantDashboard: () => null,
  }),
);
vi.mock("@/features/claims/components/claim-workspace", () => ({
  ClaimWorkspace: () => <p>Resolved Claim workspace</p>,
}));
vi.mock("@/features/claims/components/claim-review", () => ({
  ClaimReview: () => <div data-testid="claim-review" />,
}));
vi.mock("@/features/claims/components/claim-review-queue", () => ({
  ClaimReviewQueue: () => <div data-testid="claim-review-queue" />,
}));
vi.mock("@/features/participations/components/participant-coordination", () => ({
  ParticipantCoordination: ({ project }: { project?: { location: string } }) => (
    <div
      data-testid="project-participations-body"
      data-project-location={project?.location}
    />
  ),
}));
vi.mock("@/features/participations/components/participant-details", () => ({
  ParticipantDetails: () => <div data-testid="participant-details" />,
}));
vi.mock("@/features/participations/components/hosted-participant-report", () => ({
  HostedParticipantReport: ({
    project,
  }: {
    project?: {
      name: string;
      location: string;
      country: string;
      archived: boolean;
    };
  }) => (
    <div data-testid="hosted-report-result">
      {project && <h2>{project.name}</h2>}
      Resolved Hosted report {project?.name} {project?.location}{" "}
      {project?.country} {project?.archived ? "archived" : "active"}
    </div>
  ),
}));
vi.mock(
  "@/features/partnerships/components/partnership-actions",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/features/partnerships/components/partnership-actions")
      >();
    return {
      ...actual,
      PartnershipActions: (props: { projectId?: string }) =>
        mocks.realActions ? (
          <actual.PartnershipActions {...props} />
        ) : (
          <div data-testid="new-setup-link" />
        ),
    };
  },
);
vi.mock(
  "@/features/partnerships/components/project-partnership-manager",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/features/partnerships/components/project-partnership-manager")
      >();
    return {
      ProjectPartnershipManager: (props: {
        canCreate: boolean;
        canRemove: boolean;
      }) =>
        mocks.realActions ? (
          <actual.ProjectPartnershipManager {...props} />
        ) : (
          <div data-testid="project-partnership-list" />
        ),
    };
  },
);
vi.mock("@/features/projects/components/project-workspace", () => ({
  ProjectWorkspace: () => <p>Resolved Project workspace</p>,
}));
vi.mock("@/features/partnerships/components/setup-link", () => ({
  CreateSetupLinkDialog: () => null,
  SetupLinkList: () => <p>Setup link list</p>,
}));

import LocalizedClaimReviewQueuePage from "@/app/[locale]/(protected)/claims/page";
import LocalizedPartnerOrganizationsPage from "@/app/[locale]/(protected)/partners/page";
import LocalizedClaimPage, {
  metadata as LocalizedClaimPageMetadata,
} from "@/app/[locale]/(protected)/partnerships/[partnershipId]/claim/page";
import LocalizedClaimReviewPage, {
  metadata as LocalizedClaimReviewPageMetadata,
} from "@/app/[locale]/(protected)/partnerships/[partnershipId]/claim/review/page";
import LocalizedParticipantDetailsPage, {
  metadata as LocalizedParticipantDetailsPageMetadata,
} from "@/app/[locale]/(protected)/partnerships/[partnershipId]/participations/[participationId]/page";
import LocalizedPartnershipParticipantsPage, {
  metadata as LocalizedPartnershipParticipantsPageMetadata,
} from "@/app/[locale]/(protected)/partnerships/[partnershipId]/participations/page";
import LocalizedProjectPage from "@/app/[locale]/(protected)/projects/[id]/page";
import LocalizedHostedParticipantsPage, {
  metadata as LocalizedHostedParticipantsPageMetadata,
} from "@/app/[locale]/(protected)/projects/[id]/participants/page";
import ParticipantPage from "@/app/[locale]/(setup)/participant/page";
import { PartnershipActionsSection } from "@/features/partnerships/components/partnership-actions-section";

const routes = [
  {
    path: "/[locale]/partnerships/[partnershipId]/claim",
    Page: LocalizedClaimPage,
    content: "Resolved Claim workspace",
    staticHeader: false,
  },
  {
    path: "/[locale]/claims",
    Page: LocalizedClaimReviewQueuePage,
    content: 'data-testid="claim-review-queue"',
    staticHeader: true,
  },
  {
    path: "/[locale]/partnerships/[partnershipId]/claim/review",
    Page: LocalizedClaimReviewPage,
    content: 'data-testid="claim-review"',
    staticHeader: false,
  },
  {
    path: "/[locale]/partnerships/[partnershipId]/participations",
    Page: LocalizedPartnershipParticipantsPage,
    content: 'data-testid="project-participations-body"',
    staticHeader: false,
  },
  {
    path: "/[locale]/partnerships/[partnershipId]/participations/[participationId]",
    Page: LocalizedParticipantDetailsPage,
    content: 'data-testid="participant-details"',
    staticHeader: false,
  },
  {
    path: "/[locale]/projects/[id]/participants",
    Page: LocalizedHostedParticipantsPage,
    content: "Resolved Hosted report",
    staticHeader: false,
  },
  {
    path: "/[locale]/partners",
    Page: LocalizedPartnerOrganizationsPage,
    content: 'data-testid="project-partnership-list"',
    pending: 'data-testid="partnerships-results-loading"',
    staticHeader: true,
  },
  {
    path: "/[locale]/projects/[id]",
    Page: LocalizedProjectPage,
    content: "Resolved Project workspace",
    staticHeader: false,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.membership.mockResolvedValue(true);
  mocks.permissions.mockResolvedValue(false);
  mocks.session.mockResolvedValue(null);
  mocks.ready.mockReturnValue(null);
  mocks.listHostedOptions.mockResolvedValue([]);
  mocks.realActions = false;
});

it.each([
  { path: "[locale]/claim", Page: LocalizedClaimPage },
  { path: "[locale]/claim/review", Page: LocalizedClaimReviewPage },
])(
  "$path uses partnershipId without the former id parameter",
  async ({ Page }) => {
    mocks.query.mockResolvedValue(undefined);
    const destination = new PassThrough();
    destination.resume();
    const complete = new Promise<void>((resolve) =>
      destination.on("end", resolve),
    );
    const errors: unknown[] = [];
    const { pipe } = renderToPipeableStream(
      <NextIntlClientProvider locale="de" messages={messages} timeZone="UTC">
        <Page
          params={Promise.resolve({ partnershipId: "requested-partnership" })}
        />
      </NextIntlClientProvider>,
      {
        onShellReady: () => pipe(destination),
        onError: (error) => {
          errors.push(error);
        },
      },
    );
    await complete;
    expect(errors).toEqual([]);
    const scopedInputs = mocks.query.mock.calls
      .map(([options]) => options.input)
      .filter((input) => input !== undefined);
    expect(scopedInputs.length).toBeGreaterThan(0);
    expect(scopedInputs).toEqual(
      scopedInputs.map(() => ({ partnershipId: "requested-partnership" })),
    );
  },
);

const hostedProjectContext = {
  id: "project-9",
  relationship: "hosted",
  name: "Workshop",
  country: "FR",
  location: "Paris",
  startDate: new Date("2026-03-10T00:00:00Z"),
  endDate: new Date("2026-03-15T00:00:00Z"),
  partnerOrganizations: [{ organizationName: "Alpha Mobility" }],
  archived: false,
};

const partnerProjectContext = {
  id: "project-9",
  relationship: "partner",
  partnership: { id: "partner-9" },
  name: "Workshop",
  country: "FR",
  location: "Paris",
  startDate: new Date("2026-03-10T00:00:00Z"),
  endDate: new Date("2026-03-15T00:00:00Z"),
  hostingOrganization: { id: "host-9", name: "Hosting Organization" },
  archived: false,
};

it("streams the Hosted report with authorized Project context", async () => {
  mocks.permissions.mockResolvedValue(true);
  mocks.query
    .mockResolvedValueOnce({
      ...hostedProjectContext,
      archived: true,
    })
    .mockResolvedValueOnce({ projectId: "project-9" });
  const destination = new PassThrough();
  let html = "";
  destination.setEncoding("utf8");
  destination.on("data", (chunk: string) => {
    html += chunk;
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const errors: unknown[] = [];
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedHostedParticipantsPage
        params={Promise.resolve({ id: "project-9" })}
      />
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  await complete;
  expect(errors).toEqual([]);
  expect(html).toContain("Workshop");
  expect(html).toContain("Paris");
  expect(html).toContain("FR");
  expect(html).toContain("Resolved Hosted report");
  expect(html).toContain("archived");
  expect(html).not.toContain('data-testid="new-setup-link"');
  expect(html).toContain('data-testid="protected-page-header"');
});

it("keeps one page heading when the initial Hosted report fails and recovers", async () => {
  mocks.query
    .mockResolvedValueOnce(hostedProjectContext)
    .mockRejectedValueOnce(new Error("temporary failure"));
  const destination = new PassThrough();
  let html = "";
  destination.setEncoding("utf8");
  destination.on("data", (chunk: string) => {
    html += chunk;
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const errors: unknown[] = [];
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedHostedParticipantsPage
        params={Promise.resolve({ id: "project-9" })}
      />
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  await complete;
  expect(errors).toEqual([]);
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).toContain(">Workshop</h2>");
});

it("streams the real Host header while the report remains pending", async () => {
  let resolveReport!: (value: unknown) => void;
  mocks.query
    .mockResolvedValueOnce({
      ...hostedProjectContext,
      archived: true,
    })
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveReport = resolve;
      }),
    );
  const destination = new PassThrough();
  let html = "";
  const shell = new Promise<void>((resolve) => {
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
      if (
        html.includes(messages.participations.loading.report) &&
        html.includes('data-slot="skeleton"')
      )
        resolve();
    });
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const errors: unknown[] = [];
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedHostedParticipantsPage
        params={Promise.resolve({ id: "project-9" })}
      />
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  try {
    await shell;
    expect(html).toContain(">Participants</h1>");
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain("/projects/project-9");
    expect(html).not.toContain("Resolved Hosted report");
  } finally {
    resolveReport({ projectId: "project-9" });
    await complete;
  }
  expect(errors).toEqual([]);
  expect(html).toContain("Resolved Hosted report");
});

it("streams the Host heading before create permission, then the granted action before the report", async () => {
  mocks.realActions = true;
  const create = Promise.withResolvers<boolean>();
  mocks.permissions.mockReturnValueOnce(create.promise);
  let resolveReport!: (value: unknown) => void;
  let calls = 0;
  mocks.query.mockImplementation((options) => {
    if (options.queryKey) return Promise.resolve([]);
    if (calls++ === 0) return Promise.resolve(hostedProjectContext);
    return new Promise((resolve) => {
      resolveReport = resolve;
    });
  });
  const destination = new PassThrough();
  let html = "";
  const shell = new Promise<void>((resolve) => {
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
      if (html.includes(messages.participations.loading.report)) resolve();
    });
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const errors: unknown[] = [];
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedHostedParticipantsPage
        params={Promise.resolve({ id: "project-9" })}
      />
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  try {
    await shell;
    expect(html).toContain('data-testid="protected-page-header"');
    expect(html).toMatch(/<h1\b/);
    expect(html).not.toContain('data-testid="new-setup-link"');
    expect(html).not.toContain('data-testid="page-actions-more"');
    create.resolve(true);
    await expect.poll(() => html).toContain('data-testid="new-setup-link"');
    expect(html).not.toContain("Resolved Hosted report");
    expect(
      mocks.query.mock.calls.map(([options]) => options.queryKey).filter(Boolean),
    ).toEqual([["hosted-options"], ["organization-options"]]);
  } finally {
    create.resolve(false);
    resolveReport({ projectId: "project-9" });
    await complete;
  }
  expect(errors).toEqual([]);
});

it.each(["denied", "unavailable"])(
  "keeps Host read results when setup permission is %s",
  async (result) => {
    mocks.permissions.mockImplementationOnce(async () => {
      if (result === "unavailable") throw new Error();
      return false;
    });
    mocks.query
      .mockResolvedValueOnce(hostedProjectContext)
      .mockResolvedValueOnce({ projectId: "project-9" });
    const destination = new PassThrough();
    let html = "";
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
    });
    const complete = new Promise<void>((resolve) =>
      destination.on("end", resolve),
    );
    const errors: unknown[] = [];
    const { pipe } = renderToPipeableStream(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        <LocalizedHostedParticipantsPage
          params={Promise.resolve({ id: "project-9" })}
        />
      </NextIntlClientProvider>,
      {
        onShellReady: () => pipe(destination),
        onError: (error) => {
          errors.push(error);
        },
      },
    );
    await complete;
    expect(errors).toEqual([]);
    expect(html).toContain('data-testid="protected-page-header"');
    expect(html).toContain('data-testid="hosted-report-result"');
    expect(html).not.toContain('data-testid="new-setup-link"');
    expect(html).not.toContain('data-page-action-placeholder="new-setup-link"');
    expect(html).not.toContain('data-testid="page-actions-more"');
    expect(
      mocks.query.mock.calls.map(([options]) => options.queryKey).filter(Boolean),
    ).toEqual([]);
  },
);

it.each([2, 7])(
  "streams authorized Project facts and Joined layout with %i Participations before the list resolves",
  async (participantCount) => {
    let resolveList!: (value: unknown) => void;
    mocks.query
      .mockResolvedValueOnce({ projectId: "project-9" })
      .mockResolvedValueOnce({
        ...partnerProjectContext,
        participantCount,
      })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveList = resolve;
        }),
      );
    const destination = new PassThrough();
    let html = "";
    const shell = new Promise<void>((resolve) => {
      destination.setEncoding("utf8");
      destination.on("data", (chunk: string) => {
        html += chunk;
        if (
          html.includes('data-testid="joined-participants"') &&
          html.includes('data-variant="ember"')
        )
          resolve();
      });
    });
    const complete = new Promise<void>((resolve) =>
      destination.on("end", resolve),
    );
    const errors: unknown[] = [];
    const { pipe } = renderToPipeableStream(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        <LocalizedPartnershipParticipantsPage
          params={Promise.resolve({ partnershipId: "partner-9" })}
        />
      </NextIntlClientProvider>,
      {
        onShellReady: () => pipe(destination),
        onError: (error) => {
          errors.push(error);
        },
      },
    );
    try {
      await shell;
      expect(html).toContain('data-testid="protected-page-header"');
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain('data-project-name="Workshop"');
      expect(html).toContain('data-host-name="Hosting Organization"');
      expect(html).toContain('data-place="Paris"');
      expect(html).toContain('data-testid="project-active-status"');
      expect(html).toContain(`data-count="${participantCount}"`);
      expect(html).toContain('data-testid="joined-participations-count"');
      expect(html.includes('data-testid="joined-participant-filters"')).toBe(
        participantCount > 6,
      );
      expect(html).not.toContain('data-testid="project-participations-body"');
    } finally {
      resolveList({ projectId: "project-9" });
      await complete;
    }
    expect(errors).toEqual([]);
    expect(html).toContain(
      'data-testid="project-participations-body" data-project-location="Paris"',
    );
  },
);

it.each([
  {
    name: "authorized",
    scope: true,
    partnership: "partner-9",
    permission: true,
    readyUser: "user-9",
    archived: false,
    visible: true,
    disabled: false,
  },
  {
    name: "archived",
    scope: true,
    partnership: "partner-9",
    permission: true,
    readyUser: "user-9",
    archived: true,
    visible: true,
    disabled: true,
  },
  {
    name: "scope denied",
    scope: false,
    partnership: "partner-9",
    permission: true,
    readyUser: "user-9",
    archived: false,
    visible: false,
    disabled: false,
  },
  {
    name: "different partnership",
    scope: true,
    partnership: "other",
    permission: true,
    readyUser: "user-9",
    archived: false,
    visible: false,
    disabled: false,
  },
  {
    name: "permission denied",
    scope: true,
    partnership: "partner-9",
    permission: false,
    readyUser: "user-9",
    archived: false,
    visible: false,
    disabled: false,
  },
  {
    name: "identity changed",
    scope: true,
    partnership: "partner-9",
    permission: true,
    readyUser: "other",
    archived: false,
    visible: false,
    disabled: false,
  },
])(
  "fails closed for action intersection: $name",
  async ({
    scope,
    partnership,
    permission,
    readyUser,
    archived,
    visible,
    disabled,
  }) => {
    mocks.session.mockResolvedValue({
      user: { id: "user-9" },
      session: { activeOrganizationId: "org-9" },
    });
    mocks.ready.mockReturnValue({
      userId: readyUser,
      organizationId: "org-9",
      role: "owner",
    });
    mocks.permissions.mockResolvedValue(permission);
    mocks.query.mockResolvedValueOnce(
      scope ? { projectId: "project-9" } : undefined,
    );
    if (scope)
      mocks.query.mockResolvedValueOnce({
        ...partnerProjectContext,
        partnership: { id: partnership },
        archived,
        participantCount: 0,
      });
    mocks.query.mockResolvedValueOnce({ projectId: "project-9" });
    const destination = new PassThrough();
    let html = "";
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
    });
    const complete = new Promise<void>((resolve) =>
      destination.on("end", resolve),
    );
    const errors: unknown[] = [];
    const { pipe } = renderToPipeableStream(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        <LocalizedPartnershipParticipantsPage
          params={Promise.resolve({ partnershipId: "partner-9" })}
        />
      </NextIntlClientProvider>,
      {
        onShellReady: () => pipe(destination),
        onError: (error) => {
          errors.push(error);
        },
      },
    );
    await complete;
    expect(errors).toEqual([]);
    expect(html).toContain(">Participations</h1>");
    expect(html.includes('data-testid="add-registered-person"')).toBe(visible);
    if (visible) {
      const button = html.match(
        /<button[^>]*data-testid="add-registered-person"[^>]*>/,
      )?.[0];
      expect(button).toBeDefined();
      expect(/\sdisabled(?:=|\s|>)/.test(button ?? "")).toBe(disabled);
    }
  },
);

it("streams the authorized Claim review header before its pending draft", async () => {
  const draft = Promise.withResolvers<undefined>();
  const details = {
    projectId: "workshop",
    projectName: "Workshop",
    organizationName: "Partner Organization",
  };
  mocks.query.mockImplementation(({ queryKey }) => {
    if (queryKey?.[1] === "getReviewDetails") return Promise.resolve(details);
    if (queryKey?.[1] === "getDraft") return draft.promise;
    return Promise.resolve();
  });
  const destination = new PassThrough();
  let html = "";
  destination.setEncoding("utf8");
  destination.on("data", (chunk: string) => {
    html += chunk;
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const errors: unknown[] = [];
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedClaimReviewPage
        params={Promise.resolve({ partnershipId: "requested-partnership" })}
      />
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  try {
    await expect.poll(() => html).toContain('data-slot="skeleton"');
    expect(html).toContain('data-testid="protected-page-header"');
    expect(html).toContain('data-testid="protected-page-body"');
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('data-claim-review-context="resolved"');
    expect(html).not.toContain('data-testid="claim-review"');
  } finally {
    draft.resolve(undefined);
    await complete;
  }
  expect(errors).toEqual([]);
  expect(html).toContain('data-testid="claim-review"');
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(
    mocks.query.mock.calls.filter(
      ([{ queryKey }]) => queryKey?.[1] === "getReviewDetails",
    ),
  ).toEqual([
    [
      {
        input: { partnershipId: "requested-partnership" },
        queryKey: ["claims", "getReviewDetails"],
      },
    ],
  ]);
  expect(mocks.query).toHaveBeenCalledWith({ input: { projectId: "workshop" } });
  expect(mocks.query).toHaveBeenCalledTimes(5);
});

it("degrades the review context instead of failing the page when refused", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.query.mockRejectedValue(new ORPCError("FORBIDDEN"));
  const destination = new PassThrough();
  destination.resume();
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const errors: unknown[] = [];
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedClaimReviewPage
        params={Promise.resolve({ partnershipId: "requested-partnership" })}
      />
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  await complete;
  expect(errors).toEqual([]);
  expect(log).not.toHaveBeenCalled();
  log.mockRestore();
});

it("logs an unexpected Claim review context failure", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.query.mockRejectedValue(new Error("connection reset"));
  const destination = new PassThrough();
  destination.resume();
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedClaimReviewPage
        params={Promise.resolve({ partnershipId: "requested-partnership" })}
      />
    </NextIntlClientProvider>,
    { onShellReady: () => pipe(destination) },
  );
  await complete;
  expect(log).toHaveBeenCalledWith("Claim review header context failed.");
  log.mockRestore();
});

it.each(routes.filter(({ staticHeader }) => staticHeader))(
  "$path streams a loading region before request data resolves",
  async ({ Page, content, pending = 'data-slot="skeleton"' }) => {
    let resolveData!: (value: undefined) => void;
    const data = new Promise<undefined>((resolve) => {
      resolveData = resolve;
    });
    mocks.query.mockReturnValue(data);
    const destination = new PassThrough();
    let html = "";
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
    });
    const complete = new Promise<void>((resolve) =>
      destination.on("end", resolve),
    );
    const errors: unknown[] = [];
    const { pipe } = renderToPipeableStream(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        <div>
          <Page
            params={Promise.resolve({
              id: "partnership-1",
              partnershipId: "partnership-1",
              participationId: "participation-1",
            })}
          />
        </div>
      </NextIntlClientProvider>,
      {
        onShellReady: () => pipe(destination),
        onError: (error) => {
          errors.push(error);
        },
      },
    );
    try {
      await expect.poll(() => html).toContain(pending);
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).not.toContain(content);
    } finally {
      resolveData(undefined);
      await complete;
    }
    expect(errors).toEqual([]);
    expect(html).toContain(content);
  },
);

it.each(routes)(
  "$path skips scoped work without active Organization Membership",
  async ({ Page }) => {
    mocks.membership.mockResolvedValue(false);
    expect(
      await Page({
        params: Promise.resolve({
          id: "partnership-1",
          partnershipId: "partnership-1",
          participationId: "participation-1",
        }),
      }),
    ).toBeNull();
    expect(mocks.membership).toHaveBeenCalledOnce();
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.canViewPartnerNetwork).not.toHaveBeenCalled();
    expect(mocks.permissions).not.toHaveBeenCalled();
  },
);

const partnershipRow = {
  id: "partnership-1",
  projectId: "workshop",
  projectName: "Workshop",
  organizationId: "partner-1",
  organizationName: "Example Partner Organization",
  assignedAt: new Date("2026-01-01T00:00:00Z"),
  costTrackerArchived: false,
};

it.each([false, true])(
  "loads readable rows without create permission when delete is %s",
  async (canRemove) => {
    mocks.realActions = true;
    mocks.permissions.mockImplementation(
      async (_headers, { projectPartnership }) => {
        if (projectPartnership.includes("create"))
          throw new ORPCError("FORBIDDEN");
        return canRemove;
      },
    );
    mocks.query.mockResolvedValue(undefined);
    const queryClient = new QueryClient();
    queryClient.setQueryData(["partnership-list"], [partnershipRow]);
    const destination = new PassThrough();
    let html = "";
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
    });
    const complete = new Promise<void>((resolve) =>
      destination.on("end", resolve),
    );
    const { pipe } = renderToPipeableStream(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        <QueryClientProvider client={queryClient}>
          <LocalizedPartnerOrganizationsPage />
        </QueryClientProvider>
      </NextIntlClientProvider>,
      { onShellReady: () => pipe(destination) },
    );
    await complete;
    expect(html).toContain('data-testid="partner-guide-trigger"');
    expect(html).toContain('data-testid="partnership-row-partnership-1"');
    expect(html.includes('data-testid="partnership-actions-partnership-1"')).toBe(
      canRemove,
    );
    expect(html).not.toContain(
      'data-testid="partner-organizations-tab-invitations"',
    );
    expect(html).not.toContain('data-testid="new-setup-link"');
    expect(mocks.query.mock.calls.map(([options]) => options.queryKey)).toEqual([
      ["partnership-list"],
    ]);
  },
);

it.each(["rows", "actions"])(
  "streams Partners with independent gates when %s resolve first",
  async (first) => {
    const create = Promise.withResolvers<boolean>();
    const remove = Promise.withResolvers<boolean>();
    mocks.permissions.mockImplementation((_headers, { projectPartnership }) =>
      projectPartnership.includes("create") ? create.promise : remove.promise,
    );
    mocks.realActions = true;
    const projects = Promise.withResolvers<void>();
    const organizations = Promise.withResolvers<void>();
    const list = Promise.withResolvers<void>();
    const queryClient = new QueryClient();
    mocks.query.mockImplementation(({ queryKey }) => {
      if (queryKey[0] === "hosted-options") return projects.promise;
      if (queryKey[0] === "organization-options") return organizations.promise;
      return list.promise.then(() =>
        queryClient.setQueryData(["partnership-list"], [partnershipRow]),
      );
    });
    const destination = new PassThrough();
    let html = "";
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
    });
    const complete = new Promise<void>((resolve) =>
      destination.on("end", resolve),
    );
    const errors: unknown[] = [];
    const { pipe } = renderToPipeableStream(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        <QueryClientProvider client={queryClient}>
          <LocalizedPartnerOrganizationsPage />
        </QueryClientProvider>
      </NextIntlClientProvider>,
      {
        onShellReady: () => pipe(destination),
        onError: (error) => {
          errors.push(error);
        },
      },
    );
    try {
      await expect
        .poll(() => html)
        .toContain('data-testid="partnerships-results-loading"');
      expect(html).toContain('data-testid="protected-page-header"');
      expect(html).toContain('data-testid="protected-page-body"');
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain('data-testid="partner-guide-trigger"');
      expect(html).not.toContain('role="tablist"');
      expect(html).not.toContain('data-slot="card"');
      expect(html).not.toContain(
        'data-testid="partner-organizations-tab-invitations"',
      );
      expect(html).not.toContain('data-testid="new-setup-link"');
      expect(html).not.toContain('data-testid="partnership-row-partnership-1"');
      await expect
        .poll(() => mocks.query.mock.calls.map(([options]) => options.queryKey))
        .toContainEqual(["partnership-list"]);

      create.resolve(true);
      await expect
        .poll(() => html)
        .toContain('data-testid="partner-organizations-tab-invitations"');
      expect(html).toContain(
        'data-testid="partner-organizations-tab-partnerships"',
      );
      await expect
        .poll(() => html)
        .toMatch(
          /data-testid="partner-organizations-tabs"[\s\S]*data-testid="partnerships-results-loading"/,
        );
      expect(html).not.toContain('data-slot="card"');
      expect(html).not.toContain('data-testid="partnership-filter"');
      expect(html).not.toContain('data-testid="new-setup-link"');
      expect(html).not.toContain('data-testid="partnership-row-partnership-1"');
      await expect
        .poll(() => mocks.query.mock.calls.map(([options]) => options.queryKey))
        .toEqual(
          expect.arrayContaining([["hosted-options"], ["organization-options"]]),
        );

      list.resolve();
      if (first === "rows") {
        remove.resolve(false);
        await expect
          .poll(() => html)
          .toContain('data-testid="partnership-row-partnership-1"');
        expect(html).not.toContain('data-testid="new-setup-link"');
      } else {
        projects.resolve();
        organizations.resolve();
        await expect.poll(() => html).toContain('data-testid="new-setup-link"');
        expect(html).not.toContain('data-testid="partnership-row-partnership-1"');
      }
    } finally {
      create.resolve(true);
      remove.resolve(false);
      list.resolve();
      projects.resolve();
      organizations.resolve();
      await complete;
    }
    expect(errors).toEqual([]);
    expect(html).toContain('data-testid="partnership-project-workshop"');
    expect(html).toContain('data-testid="partnership-filter"');
    const action = html.match(
      /<button[^>]*data-testid="new-setup-link"[^>]*>/,
    )?.[0];
    expect(action).toBeDefined();
    expect(action).not.toMatch(/\s(?:aria-)?disabled(?:=|\s|>)/);
    expect(
      mocks.permissions.mock.calls.filter(([, permissions]) =>
        permissions.projectPartnership?.includes("create"),
      ),
    ).toHaveLength(1);
  },
);

it("keys the actions error boundary to the active Organization", async () => {
  mocks.query.mockResolvedValue(undefined);
  mocks.requireSession.mockResolvedValueOnce({
    session: { activeOrganizationId: "first" },
  });
  const first = await PartnershipActionsSection();
  mocks.requireSession.mockResolvedValueOnce({
    session: { activeOrganizationId: "second" },
  });
  const second = await PartnershipActionsSection();
  expect(first.props.children.key).toBe("first");
  expect(second.props.children.key).toBe("second");
});

it("continues to the consumer when either optional prefetch fails", async () => {
  mocks.permissions.mockResolvedValue(true);
  mocks.query.mockImplementation((options) =>
    options.queryKey?.[0].endsWith("-options")
      ? Promise.reject(new Error("private"))
      : Promise.resolve(),
  );
  const destination = new PassThrough();
  let html = "";
  destination.setEncoding("utf8");
  destination.on("data", (chunk: string) => {
    html += chunk;
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedPartnerOrganizationsPage />
    </NextIntlClientProvider>,
    { onShellReady: () => pipe(destination) },
  );
  await complete;
  expect(html).toContain('data-testid="new-setup-link"');
  expect(html).not.toContain("private");
});

it("Participant personal page requires a session, not active Organization Membership", async () => {
  mocks.membership.mockResolvedValue(false);
  expect(await ParticipantPage()).not.toBeNull();
  expect(mocks.requireSession).toHaveBeenCalledOnce();
  expect(mocks.membership).not.toHaveBeenCalled();
});

it("waits for the Claim workspace before committing its header", async () => {
  let resolveQuery!: (value: undefined) => void;
  mocks.query.mockReturnValue(
    new Promise<undefined>((resolve) => {
      resolveQuery = resolve;
    }),
  );
  const destination = new PassThrough();
  let html = "";
  destination.setEncoding("utf8");
  destination.on("data", (chunk: string) => {
    html += chunk;
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <LocalizedClaimPage
        params={Promise.resolve({ partnershipId: "partnership-1" })}
      />
    </NextIntlClientProvider>,
    { onShellReady: () => pipe(destination) },
  );
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(html).not.toContain(">Claim</h1>");
  expect(html).not.toContain("Resolved Claim workspace");
  resolveQuery(undefined);
  await complete;
  expect(html).toContain(">Claim</h1>");
  expect(html).toContain("Resolved Claim workspace");
});

it("waits for scoped Participation details before streaming the real header", async () => {
  const details = {
    projectId: "project-9",
    projectName: "Workshop",
    projectArchived: false,
    participation: {
      id: "participation-1",
      displayName: "Registered Participant",
    },
    correctionContext: {
      userId: "user-9",
      hostOrganizationId: "host-9",
      partnerOrganizationId: "partner-9",
      assignedCoordinator: true,
    },
  };
  const query = Promise.withResolvers<typeof details>();
  const input = { partnershipId: "partnership-1", id: "participation-1" };
  mocks.query.mockReturnValue(query.promise);
  mocks.session.mockResolvedValue({
    user: { id: "user-9" },
    session: { activeOrganizationId: "partner-9" },
  });
  const destination = new PassThrough();
  let html = "";
  destination.setEncoding("utf8");
  destination.on("data", (chunk: string) => {
    html += chunk;
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const errors: unknown[] = [];
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      <div>
        <Suspense fallback={<div data-testid="participation-route-pending" />}>
          <LocalizedParticipantDetailsPage
            params={Promise.resolve({
              partnershipId: "partnership-1",
              participationId: "participation-1",
            })}
          />
        </Suspense>
      </div>
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  try {
    await expect
      .poll(() => html)
      .toContain('data-testid="participation-route-pending"');
    await expect.poll(() => mocks.query.mock.calls).toEqual([[{ input }]]);
    expect(html).not.toMatch(/<h1\b/);
    expect(html).not.toContain('data-testid="protected-page-header"');
    expect(html).not.toContain('data-testid="participant-details"');
  } finally {
    query.resolve(details);
    await complete;
  }
  expect(errors).toEqual([]);
  expect(html).toContain('data-testid="protected-page-header"');
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).toContain('href="/projects/project-9"');
  expect(html).toContain('href="/partnerships/partnership-1/participations"');
  expect(html).toContain('data-testid="protected-page-body"');
  expect(html).toContain('data-testid="participant-details"');
});

it.each(
  routes.filter(({ path }) => /\[[^\]]+\]/.test(path.replace("/[locale]", ""))),
)(
  "$path waits for route identity before committing",
  async ({ Page, content }) => {
    mocks.query.mockResolvedValue(undefined);
    let resolveParams!: (value: {
      id: string;
      partnershipId: string;
      participationId: string;
    }) => void;
    const params = new Promise<{
      id: string;
      partnershipId: string;
      participationId: string;
    }>((resolve) => {
      resolveParams = resolve;
    });
    const destination = new PassThrough();
    let html = "";
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
    });
    const complete = new Promise<void>((resolve) =>
      destination.on("end", resolve),
    );
    const { pipe } = renderToPipeableStream(
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
        <Page params={params} />
      </NextIntlClientProvider>,
      { onShellReady: () => pipe(destination) },
    );
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(html).not.toContain(content);
    resolveParams({
      id: "partnership-1",
      partnershipId: "partnership-1",
      participationId: "participation-1",
    });
    await complete;
    expect(html).toContain(content);
    expect(mocks.query).toHaveBeenCalled();
  },
);

it.each([
  ["Claim", LocalizedClaimPageMetadata],
  ["Claim review", LocalizedClaimReviewPageMetadata],
  ["Participations", LocalizedPartnershipParticipantsPageMetadata],
  ["Participation details", LocalizedParticipantDetailsPageMetadata],
  ["Participants", LocalizedHostedParticipantsPageMetadata],
])("preserves %s metadata", (title, localized) => {
  expect(localized).toEqual({ title });
});

it("streams the ready Host heading while the report is pending", async () => {
  let resolveReport!: (value: undefined) => void;
  const report = new Promise<undefined>((resolve) => {
    resolveReport = resolve;
  });
  mocks.query
    .mockResolvedValueOnce(hostedProjectContext)
    .mockReturnValueOnce(report);
  const page = await LocalizedHostedParticipantsPage({
    params: Promise.resolve({ id: "project-9" }),
  });
  const destination = new PassThrough();
  let html = "";
  const shell = new Promise<void>((resolve) => {
    destination.setEncoding("utf8");
    destination.on("data", (chunk: string) => {
      html += chunk;
      if (html.includes('data-testid="report-organization-loading"')) resolve();
    });
  });
  const complete = new Promise<void>((resolve) => destination.on("end", resolve));
  const errors: unknown[] = [];
  const { pipe } = renderToPipeableStream(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="UTC">
      {page}
    </NextIntlClientProvider>,
    {
      onShellReady: () => pipe(destination),
      onError: (error) => {
        errors.push(error);
      },
    },
  );
  try {
    await shell;
    expect(html).toContain(">Participants</h1>");
    expect(html).toContain('data-testid="protected-page-header"');
    expect(html).toContain('data-project-name="Workshop"');
    expect(html).toContain('data-place="Paris"');
    expect(html).toContain('data-partner-name="Alpha Mobility"');
    expect(html.split('data-testid="protected-page-body"')[0]).not.toContain(
      'data-slot="skeleton"',
    );
    expect(html).not.toContain("Resolved Hosted report");
  } finally {
    resolveReport(undefined);
    await complete;
  }
  expect(errors).toEqual([]);
  expect(html).toContain("Resolved Hosted report");
});
