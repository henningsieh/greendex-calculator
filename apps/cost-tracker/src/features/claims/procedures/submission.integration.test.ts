// @vitest-environment node

import { ORGANIZATION_ROLES } from "@greendex/auth/permissions";
import { PARTICIPANT_TRANSPORT_EMISSION_PROFILES } from "@greendex/config/transport-emission-profiles";
import { TRAVEL_FUNDING_RULES } from "@greendex/config/travel-funding-rules";
import { db } from "@greendex/database";
import {
  claimHistoryTable as history,
  claimsTable as claims,
  costAllocationsTable as allocations,
  hostProjectAssignmentsTable as hostAssignments,
  partnerCoordinatorAssignmentsTable as assignments,
  partnershipPayoutAccountsTable as selections,
  participantJourneysTable as journeys,
  projectParticipantsTable as participants,
  projectPartnerOrganizationsTable as partnerships,
  projectFundingSnapshotsTable as snapshots,
  projectsTable as projects,
  proofDocumentsTable as documents,
  travelCostEntryDocumentsTable as proofLinks,
  travelCostEntriesTable as entries,
} from "@greendex/database/schema";
import { createRouterClient } from "@orpc/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const authMocks = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ auth: { api: authMocks } }));

import { SEED_IDS } from "#repo/apps/calculator/scripts/seed-ids";
import { router } from "@/lib/orpc/router";

// Stable identities registered in SEED_SCENARIOS.costTrackerSubmission.
const host = SEED_IDS.organization.submissionRoleHost,
  partner = SEED_IDS.organization.submissionRolePartner,
  other = SEED_IDS.organization.submissionOther;
const actor = SEED_IDS.user.submissionRoleActor,
  participantUser = SEED_IDS.user.submissionRoleParticipantUser;
let project: string, own: string, foreign: string;
let robin: string, sam: string, outsider: string, third: string, proof: string;
const account = SEED_IDS.payoutAccount.submissionPayoutAccount0,
  alternate = SEED_IDS.payoutAccount.submissionPayoutAccount1;
const scenarioNames = [
  "in_preparation",
  "submitted",
  "rejected",
  "approved",
  "paid",
  "correction",
] as const;
type SubmissionScenario = (typeof scenarioNames)[number];
const baselines = new Map<
  SubmissionScenario,
  {
    claim: typeof claims.$inferSelect;
    doc: typeof documents.$inferSelect;
    selection: typeof selections.$inferSelect;
  }
>();
const touchedScenarios = new Set<SubmissionScenario>();
const scenarioIds = [
  {
    project: SEED_IDS.project.submissionProject3,
    own: SEED_IDS.partnership.submissionOwn4,
    foreign: SEED_IDS.partnership.submissionForeign2,
    robin: SEED_IDS.participation.submissionParticipation0,
    sam: SEED_IDS.participation.submissionParticipation1,
    outsider: SEED_IDS.participation.submissionParticipation2,
    third: SEED_IDS.participation.submissionParticipation3,
    proof: SEED_IDS.proofDocument.submissionProof2,
    claim: SEED_IDS.claim.submissionClaim1,
  }, // editable
  {
    project: SEED_IDS.project.submissionProject2,
    own: SEED_IDS.partnership.submissionOwn3,
    foreign: SEED_IDS.partnership.submissionForeign1,
    robin: SEED_IDS.participation.submissionParticipation4,
    sam: SEED_IDS.participation.submissionParticipation5,
    outsider: SEED_IDS.participation.submissionParticipation6,
    third: SEED_IDS.participation.submissionParticipation7,
    proof: SEED_IDS.proofDocument.submissionProof3,
    claim: SEED_IDS.claim.submissionClaim3,
  }, // submitted
  {
    project: SEED_IDS.project.submissionProject1,
    own: SEED_IDS.partnership.submissionOwn2,
    foreign: SEED_IDS.partnership.submissionForeign0,
    robin: SEED_IDS.participation.submissionParticipation8,
    sam: SEED_IDS.participation.submissionParticipation9,
    outsider: SEED_IDS.participation.submissionParticipation10,
    third: SEED_IDS.participation.submissionParticipation11,
    proof: SEED_IDS.proofDocument.submissionProof4,
    claim: SEED_IDS.claim.submissionClaim4,
  }, // rejected
  {
    project: SEED_IDS.project.submissionProject0,
    own: SEED_IDS.partnership.submissionOwn1,
    foreign: SEED_IDS.partnership.submissionForeign5,
    robin: SEED_IDS.participation.submissionParticipation12,
    sam: SEED_IDS.participation.submissionParticipation13,
    outsider: SEED_IDS.participation.submissionParticipation14,
    third: SEED_IDS.participation.submissionParticipation15,
    proof: SEED_IDS.proofDocument.submissionProof1,
    claim: SEED_IDS.claim.submissionClaim0,
  }, // approved
  {
    project: SEED_IDS.project.submissionProject5,
    own: SEED_IDS.partnership.submissionOwn5,
    foreign: SEED_IDS.partnership.submissionForeign4,
    robin: SEED_IDS.participation.submissionParticipation16,
    sam: SEED_IDS.participation.submissionParticipation17,
    outsider: SEED_IDS.participation.submissionParticipation18,
    third: SEED_IDS.participation.submissionParticipation19,
    proof: SEED_IDS.proofDocument.submissionProof0,
    claim: SEED_IDS.claim.submissionClaim5,
  }, // paid
  {
    project: SEED_IDS.project.submissionProject4,
    own: SEED_IDS.partnership.submissionOwn0,
    foreign: SEED_IDS.partnership.submissionForeign3,
    robin: SEED_IDS.participation.submissionParticipation20,
    sam: SEED_IDS.participation.submissionParticipation21,
    outsider: SEED_IDS.participation.submissionParticipation22,
    third: SEED_IDS.participation.submissionParticipation23,
    proof: SEED_IDS.proofDocument.submissionProof5,
    claim: SEED_IDS.claim.submissionClaim2,
  }, // correction
] as const;
function useScenario(name: SubmissionScenario) {
  touchedScenarios.add(name);
  const ids = scenarioIds[scenarioNames.indexOf(name)]!;
  project = ids.project;
  own = ids.own;
  foreign = ids.foreign;
  robin = ids.robin;
  sam = ids.sam;
  outsider = ids.outsider;
  third = ids.third;
  proof = ids.proof;
  claimId = ids.claim;
}
async function restoreScenario(name: SubmissionScenario) {
  const baseline = baselines.get(name);
  if (!baseline) throw new Error("Seed Submission baseline missing.");
  const ids = scenarioIds[scenarioNames.indexOf(name)]!;
  // One transaction, keyed by Partnership rather than Claim id: a test may
  // replace the Claim row, and a half-applied restore (worker killed or a
  // unique violation) would otherwise leave the seeded Scenario unrecoverable.
  // proof_document and travel_cost_entry cascade from their Claim.
  await db.transaction(async (tx) => {
    const partnershipClaims = tx
      .select({ id: claims.id })
      .from(claims)
      .where(eq(claims.partnershipId, ids.own));
    await tx.delete(history).where(inArray(history.claimId, partnershipClaims));
    await tx.delete(claims).where(eq(claims.partnershipId, ids.own));
    await tx.insert(claims).values(baseline.claim);
    await tx.insert(documents).values(baseline.doc).onConflictDoNothing();
    await tx
      .delete(selections)
      .where(eq(selections.partnershipId, baseline.selection.partnershipId));
    await tx.insert(selections).values(baseline.selection);
    for (const part of [ids.robin, ids.sam, ids.third] as const)
      await tx.delete(journeys).where(eq(journeys.projectParticipantId, part));
    await tx.delete(snapshots).where(eq(snapshots.projectId, ids.project));
    if (name === "correction") {
      const event = baselineCorrectionEvent;
      if (event) await tx.insert(history).values(event).onConflictDoNothing();
    }
  });
}
let baselineCorrectionEvent: typeof history.$inferSelect | undefined;
let claimId: string;
let activeOrg = partner;
let activeActor = actor;
type FreshScenario = { project: string; own: string };
async function cleanupFreshScenario(fresh: FreshScenario) {
  await db.transaction(async (tx) => {
    const partnershipClaims = tx
      .select({ id: claims.id })
      .from(claims)
      .where(eq(claims.partnershipId, fresh.own));
    await tx.delete(history).where(inArray(history.claimId, partnershipClaims));
    await tx.delete(claims).where(eq(claims.partnershipId, fresh.own));
    await tx.delete(projects).where(eq(projects.id, fresh.project));
  });
}
function createFreshScenario() {
  return db.transaction(async (tx) => {
    const [freshProject] = await tx
      .insert(projects)
      .values({
        name: "Submission integration fixture",
        startDate: new Date("2024-04-01T00:00:00.000Z"),
        endDate: new Date("2024-04-03T00:00:00.000Z"),
        location: "Riga",
        country: "LV",
        organizationId: host,
      })
      .returning({ id: projects.id });
    const [ownPartnership] = await tx
      .insert(partnerships)
      .values({ projectId: freshProject.id, organizationId: partner })
      .returning({ id: partnerships.id });
    const [foreignPartnership] = await tx
      .insert(partnerships)
      .values({ projectId: freshProject.id, organizationId: other })
      .returning({ id: partnerships.id });
    await tx.insert(hostAssignments).values({
      projectId: freshProject.id,
      userId: actor,
    });
    await tx.insert(assignments).values({
      partnershipId: ownPartnership.id,
      userId: actor,
    });
    const freshParticipants = await tx
      .insert(participants)
      .values([
        {
          projectId: freshProject.id,
          representedOrganizationId: partner,
          displayName: "Robin",
        },
        {
          projectId: freshProject.id,
          representedOrganizationId: partner,
          displayName: "Sam",
        },
        {
          projectId: freshProject.id,
          representedOrganizationId: other,
          displayName: "Outsider",
        },
        {
          projectId: freshProject.id,
          representedOrganizationId: partner,
          displayName: "Third",
        },
      ])
      .returning({ id: participants.id, displayName: participants.displayName });
    const participantId = (displayName: string) => {
      const participant = freshParticipants.find(
        (row) => row.displayName === displayName,
      );
      if (!participant)
        throw new Error(`Fresh fixture Participant ${displayName} missing.`);
      return participant.id;
    };
    const [freshClaim] = await tx
      .insert(claims)
      .values({ partnershipId: ownPartnership.id })
      .returning({ id: claims.id });
    await tx.insert(selections).values({
      partnershipId: ownPartnership.id,
      payoutAccountId: account,
    });
    const [freshProof] = await tx
      .insert(documents)
      .values({
        claimId: freshClaim.id,
        fileReference: `test/submission/${freshClaim.id}/proof`,
        originalFileName: "proof.pdf",
        mediaType: "application/pdf",
        byteSize: 1,
        checksum: "synthetic-test-proof",
      })
      .returning({ id: documents.id });
    return {
      project: freshProject.id,
      own: ownPartnership.id,
      foreign: foreignPartnership.id,
      robin: participantId("Robin"),
      sam: participantId("Sam"),
      outsider: participantId("Outsider"),
      third: participantId("Third"),
      proof: freshProof.id,
      claimId: freshClaim.id,
    };
  });
}
function activateFreshScenario(
  ids: Awaited<ReturnType<typeof createFreshScenario>>,
) {
  project = ids.project;
  own = ids.own;
  foreign = ids.foreign;
  robin = ids.robin;
  sam = ids.sam;
  outsider = ids.outsider;
  third = ids.third;
  proof = ids.proof;
  claimId = ids.claimId;
}

const freshScenarioTest = it.extend(
  "runWithFreshScenario",
  ({ signal }, { onCleanup }) => {
    let setup: ReturnType<typeof createFreshScenario> | undefined;
    let running: Promise<void> | undefined;

    onCleanup(async () => {
      const [created] = await Promise.allSettled([setup, running]);
      if (created.status === "fulfilled" && created.value) {
        await cleanupFreshScenario(created.value);
      }
    });

    return (body: () => Promise<void>) => {
      signal.throwIfAborted();
      touchedScenarios.clear();
      setup = createFreshScenario();
      running = setup.then(async (ids) => {
        signal.throwIfAborted();
        activateFreshScenario(ids);
        await body();
      });
      return running;
    };
  },
);

function itWithFreshScenario(
  name: string,
  body: () => Promise<void>,
  timeout?: number,
) {
  freshScenarioTest(
    name,
    ({ runWithFreshScenario }) => runWithFreshScenario(body),
    timeout,
  );
}

const client = createRouterClient(router, {
  context: async () => ({ headers: new Headers() }),
});
const submit = () => client.claims.submit({ partnershipId: own });

beforeAll(async () => {
  baselineCorrectionEvent = await db.query.claimHistoryTable.findFirst({
    where: eq(history.id, SEED_IDS.claimHistory.submissionId),
  });
  for (const name of scenarioNames) {
    useScenario(name);
    const claim = await db.query.claimsTable.findFirst({
      where: eq(claims.partnershipId, own),
    });
    const doc = await db.query.proofDocumentsTable.findFirst({
      where: eq(documents.id, proof),
    });
    const selection = await db.query.partnershipPayoutAccountsTable.findFirst({
      where: eq(selections.partnershipId, own),
    });
    if (!claim || !doc || !selection)
      throw new Error(
        `Seed Submission fixtures missing for "${name}" (claim ${claimId}, proof ${proof}). ` +
          "Run `pnpm run db:reset` to restore reproducible seed data.",
      );
    baselines.set(name, { claim, doc, selection });
  }
  authMocks.getSession.mockImplementation(async () => ({
    user: { id: activeActor },
    session: { activeOrganizationId: activeOrg },
  }));
});

beforeEach(() => {
  touchedScenarios.clear();
  activeOrg = partner;
  activeActor = actor;
  useScenario("in_preparation");
});
afterEach(async () => {
  for (const name of touchedScenarios) await restoreScenario(name);
});

async function prepare(amountEur = "1000.01") {
  await client.journeys.save({
    partnershipId: own,
    projectParticipantId: robin,
    origin: "Berlin",
    destination: "Riga",
    tripType: "round-trip",
    erasmusDistanceKm: "850.25",
  });
  await client.journeys.save({
    partnershipId: own,
    projectParticipantId: sam,
    origin: "Paris",
    destination: "Riga",
    tripType: "one-way",
    erasmusDistanceKm: "1030.00",
  });
  const train = await client.costs.save({
    partnershipId: own,
    transportProfile: "train",
    amountEur,
    allocationMethod: "equal",
    allocations: [{ projectParticipantId: robin }, { projectParticipantId: sam }],
  });
  const plane = await client.costs.save({
    partnershipId: own,
    transportProfile: "plane",
    amountEur: "1.00",
    allocationMethod: "amount",
    allocations: [{ projectParticipantId: sam, amountEur: "1.00" }],
  });
  await client.costs.linkDocument({
    partnershipId: own,
    entryId: train.id,
    proofDocumentId: proof,
  });
  await client.costs.linkDocument({
    partnershipId: own,
    entryId: plane.id,
    proofDocumentId: proof,
  });
  return { train, plane };
}

// This suite is the role × procedure matrix source of truth; each cell is an independently named case.
// Each generated case has a role and procedure in its test name for auditability.
const claimProcedures = [
  "claims.getDraft",
  "claims.saveDraft",
  "claims.selectPayoutAccount",
  "claims.submit",
  "claims.getHistory",
  "claims.requestCorrection",
  "claims.approve",
  "claims.reject",
  "claims.reopen",
  "claims.markPaid",
  "claims.correctPayment",
  "costs.list",
  "costs.save",
  "costs.linkDocument",
  "journeys.list",
  "journeys.save",
  "journeys.update",
] as const;
type ClaimProcedure = (typeof claimProcedures)[number];
const partnerProcedures: readonly ClaimProcedure[] = [
  "claims.getDraft",
  "claims.saveDraft",
  "claims.selectPayoutAccount",
  "claims.submit",
  "claims.getHistory",
  "costs.list",
  "costs.save",
  "costs.linkDocument",
  "journeys.list",
  "journeys.save",
  "journeys.update",
];
const hostProcedures: readonly ClaimProcedure[] = [
  "claims.getDraft",
  "claims.getHistory",
  "claims.requestCorrection",
  "claims.approve",
  "claims.reject",
  "claims.reopen",
  "claims.markPaid",
  "claims.correctPayment",
];
const roles = [
  {
    name: "Partner assigned coordinator",
    side: "partner",
    role: ORGANIZATION_ROLES.ProjectCoordinator,
    assigned: true,
    userId: SEED_IDS.user.submissionUser12,
  },
  {
    name: "Partner owner",
    side: "partner",
    role: ORGANIZATION_ROLES.OrganizationOwner,
    assigned: false,
    userId: SEED_IDS.user.submissionUser10,
  },
  {
    name: "Partner admin",
    side: "partner",
    role: ORGANIZATION_ROLES.OrganizationAdmin,
    assigned: false,
    userId: SEED_IDS.user.submissionUser11,
  },
  {
    name: "Partner unassigned coordinator",
    side: "partner",
    role: ORGANIZATION_ROLES.ProjectCoordinator,
    assigned: false,
    userId: SEED_IDS.user.submissionUser13,
  },
  {
    name: "Partner unassigned participant",
    side: "partner",
    role: ORGANIZATION_ROLES.Participant,
    assigned: false,
    userId: SEED_IDS.user.submissionUser15,
  },
  {
    name: "Partner participant",
    side: "partner",
    role: ORGANIZATION_ROLES.Participant,
    assigned: true,
    userId: SEED_IDS.user.submissionUser14,
  },
  {
    name: "Hosting assigned coordinator",
    side: "host",
    role: ORGANIZATION_ROLES.ProjectCoordinator,
    assigned: true,
    userId: SEED_IDS.user.submissionUser6,
  },
  {
    name: "Hosting owner",
    side: "host",
    role: ORGANIZATION_ROLES.OrganizationOwner,
    assigned: false,
    userId: SEED_IDS.user.submissionUser3,
  },
  {
    name: "Hosting admin",
    side: "host",
    role: ORGANIZATION_ROLES.OrganizationAdmin,
    assigned: false,
    userId: SEED_IDS.user.submissionUser5,
  },
  {
    name: "Hosting unassigned coordinator",
    side: "host",
    role: ORGANIZATION_ROLES.ProjectCoordinator,
    assigned: false,
    userId: SEED_IDS.user.submissionUser7,
  },
  {
    name: "Hosting unassigned participant",
    side: "host",
    role: ORGANIZATION_ROLES.Participant,
    assigned: false,
    userId: SEED_IDS.user.submissionUser9,
  },
  {
    name: "Hosting participant",
    side: "host",
    role: ORGANIZATION_ROLES.Participant,
    assigned: true,
    userId: SEED_IDS.user.submissionUser8,
  },
] as const;

async function invokeMatrixProcedure(procedure: ClaimProcedure, entryId: string) {
  const input = { partnershipId: own };
  switch (procedure) {
    case "claims.getDraft":
      return client.claims.getDraft(input);
    case "claims.saveDraft":
      return client.claims.saveDraft(input);
    case "claims.selectPayoutAccount":
      return client.claims.selectPayoutAccount({
        ...input,
        payoutAccountId: alternate,
      });
    case "claims.submit":
      return client.claims.submit(input);
    case "claims.getHistory":
      return client.claims.getHistory(input);
    case "claims.requestCorrection":
      return client.claims.requestCorrection({
        ...input,
        reason: "Fix evidence",
      });
    case "claims.approve":
      return client.claims.approve(input);
    case "claims.reject":
      return client.claims.reject({ ...input, reason: "Ineligible" });
    case "claims.reopen":
      return client.claims.reopen(input);
    case "claims.markPaid":
      return client.claims.markPaid({ ...input, amountEur: "100.00" });
    case "claims.correctPayment":
      return client.claims.correctPayment({ ...input, reason: "No transfer" });
    case "costs.list":
      return client.costs.list(input);
    case "costs.save":
      return client.costs.save({
        ...input,
        transportProfile: "train",
        amountEur: "10.00",
        allocationMethod: "equal",
        allocations: [{ projectParticipantId: robin }],
      });
    case "costs.linkDocument":
      return client.costs.linkDocument({
        ...input,
        entryId,
        proofDocumentId: proof,
      });
    case "journeys.list":
      return client.journeys.list(input);
    case "journeys.save":
      return client.journeys.save({
        ...input,
        projectParticipantId: third,
        origin: "Berlin",
        destination: "Riga",
        tripType: "one-way",
        erasmusDistanceKm: "850",
      });
    case "journeys.update":
      return client.journeys.update({
        ...input,
        projectParticipantId: robin,
        origin: "Tallinn",
        destination: "Riga",
        tripType: "one-way",
        erasmusDistanceKm: "850",
      });
  }
}

function isMatrixRoleAllowed(role: (typeof roles)[number]) {
  return (
    (role.role === ORGANIZATION_ROLES.ProjectCoordinator && role.assigned) ||
    role.role === ORGANIZATION_ROLES.OrganizationOwner ||
    role.role === ORGANIZATION_ROLES.OrganizationAdmin
  );
}

describe("Claim authorization matrix", () => {
  it.each(
    roles.flatMap((role) =>
      claimProcedures.map((procedure) => ({ role, procedure })),
    ),
  )("$role.name × $procedure", async ({ role, procedure }) => {
    const allowed = isMatrixRoleAllowed(role);
    const expected =
      allowed &&
      (role.side === "host" ? hostProcedures : partnerProcedures).includes(
        procedure,
      );
    const statuses: Partial<Record<ClaimProcedure, SubmissionScenario>> = {
      "claims.requestCorrection": "submitted",
      "claims.approve": "submitted",
      "claims.reject": "submitted",
      "claims.reopen": "rejected",
      "claims.markPaid": "approved",
      "claims.correctPayment": "paid",
    };
    useScenario(statuses[procedure] ?? "in_preparation");
    let entryId = "missing-entry";
    if (expected && procedure === "claims.submit") await prepare("100.00");
    if (procedure === "journeys.update") {
      await client.journeys.save({
        partnershipId: own,
        projectParticipantId: robin,
        origin: "Berlin",
        destination: "Riga",
        tripType: "one-way",
        erasmusDistanceKm: "850",
      });
      if (expected)
        await client.journeys.save({
          partnershipId: own,
          projectParticipantId: sam,
          origin: "Paris",
          destination: "Riga",
          tripType: "one-way",
          erasmusDistanceKm: "1030",
        });
    }
    if (expected && procedure === "costs.linkDocument") {
      entryId = (
        await client.costs.save({
          partnershipId: own,
          transportProfile: "train",
          amountEur: "10.00",
          allocationMethod: "equal",
          allocations: [{ projectParticipantId: robin }],
        })
      ).id;
    }
    const orgId = role.side === "host" ? host : partner;
    const person = role.userId;
    activeOrg = orgId;
    activeActor = person;
    try {
      if (expected)
        expect(await invokeMatrixProcedure(procedure, entryId)).toBeDefined();
      else
        await expect(
          invokeMatrixProcedure(procedure, entryId),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
    } finally {
      activeOrg = partner;
      activeActor = actor;
    }
  });
});

describe("Claim submission", () => {
  it("concurrent double-submit writes one submission history event", async () => {
    await prepare();
    const [first, retry] = await Promise.all([submit(), submit()]);
    expect(retry).toEqual(first);
    expect(
      (
        await db.select().from(history).where(eq(history.claimId, claimId))
      ).filter((row) => row.eventType === "submitted"),
    ).toHaveLength(1);
  });

  it("re-derives the reimbursement from the frozen band after a Partner journey correction and resubmission", async () => {
    await prepare();
    const first = await submit();
    expect(first.reimbursementAmountEur).toBe("726.00");
    const correctionInput = {
      partnershipId: own,
      projectParticipantId: robin,
      origin: "Berlin",
      destination: "Riga",
      tripType: "round-trip" as const,
      erasmusDistanceKm: "2500",
    };
    await expect(client.journeys.update(correctionInput)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await asHost();
    await review("requestCorrection", "Correct distance");
    activeOrg = partner;
    const originalClaim = (
      await db.select().from(claims).where(eq(claims.id, claimId))
    )[0];
    const frozen = await db
      .select()
      .from(snapshots)
      .where(eq(snapshots.projectId, project));
    const corrected = await client.journeys.update(correctionInput);
    expect(corrected.erasmusDistanceKm).toBe("2500.00");
    expect(
      (await db.select().from(claims).where(eq(claims.id, claimId)))[0],
    ).toEqual(originalClaim);
    expect(
      await db.select().from(snapshots).where(eq(snapshots.projectId, project)),
    ).toEqual(frozen);
    expect(await client.claims.getHistory({ partnershipId: own })).toMatchObject([
      { eventType: "submitted" },
      { eventType: "correction_requested", reason: "Correct distance" },
      {
        eventType: "journey_updated",
        actorUserId: actor,
        occurredAt: expect.any(Date),
      },
    ]);
    const second = await submit();
    expect(second).toMatchObject({
      id: first.id,
      status: "submitted",
      reimbursementAmountEur: "844.00",
    });
    await expect(client.journeys.update(correctionInput)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect((await events()).map((row) => row.eventType)).toEqual([
      "submitted",
      "correction_requested",
      "journey_updated",
      "resubmitted",
    ]);
    // Remote-DB flow exceeded 5s under load; let it finish before fixture cleanup.
  }, 15_000);

  it("concurrent resubmission retries write one resubmitted event", async () => {
    await prepare();
    await submit();
    await asHost();
    await review("requestCorrection");
    activeOrg = partner;
    const [first, retry] = await Promise.all([submit(), submit()]);
    expect(retry).toEqual(first);
    expect(
      (await events()).filter((event) => event.eventType === "resubmitted"),
    ).toHaveLength(1);
  });

  it("previews seven blocked items before a Claim exists without creating one", async () => {
    await db.delete(claims).where(eq(claims.id, claimId));
    const preview = await client.claims.previewSubmission({ partnershipId: own });
    expect(preview?.items).toHaveLength(7);
    expect(
      preview?.items.find((item) => item.key === "payoutAccount")?.passed,
    ).toBe(true);
    expect(preview?.items.find((item) => item.key === "entries")?.passed).toBe(
      false,
    );
    expect(preview?.items.every((item) => item.passed)).toBe(false);
    expect(await client.claims.getDraft({ partnershipId: own })).toBeNull();
    expect(
      await db.select().from(history).where(eq(history.claimId, claimId)),
    ).toEqual([]);
  });

  it("restricts submission preview to the partner and hides it after submission", async () => {
    await prepare();
    activeOrg = host;
    await expect(
      client.claims.previewSubmission({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    activeOrg = partner;
    await submit();
    expect(
      await client.claims.previewSubmission({ partnershipId: own }),
    ).toBeNull();
  });

  it("previews missing checklist gaps without writing claim state or history", async () => {
    await db.delete(selections).where(eq(selections.partnershipId, own));
    const before = await db.select().from(claims).where(eq(claims.id, claimId));
    const preview = await client.claims.previewSubmission({ partnershipId: own });
    if (!preview) throw new Error("Expected editable Claim preview");
    expect(preview.items).toHaveLength(7);
    expect(preview.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: "payoutAccount",
          passed: false,
          gaps: expect.arrayContaining([
            expect.objectContaining({
              id: "payoutAccountRequired",
              path: ["payoutAccount"],
            }),
          ]),
        }),
        expect.objectContaining({
          key: "entries",
          passed: false,
          gaps: expect.arrayContaining([
            expect.objectContaining({ id: "entryRequired", path: ["entries"] }),
          ]),
        }),
      ]),
    );
    expect(preview.calculatedReimbursementEur).toBeNull();
    expect(await db.select().from(claims).where(eq(claims.id, claimId))).toEqual(
      before,
    );
    expect(
      await db.select().from(history).where(eq(history.claimId, claimId)),
    ).toEqual([]);
  });

  it("marks missing covered Journey in both participation and journey checklist items", async () => {
    await prepare();
    await db.delete(journeys).where(eq(journeys.projectParticipantId, robin));
    const preview = await client.claims.previewSubmission({ partnershipId: own });
    expect(
      preview?.items.find((item) => item.key === "participations"),
    ).toMatchObject({
      passed: false,
      gaps: expect.arrayContaining([
        expect.objectContaining({ path: ["participations", robin, "journey"] }),
      ]),
    });
    expect(preview?.items.find((item) => item.key === "journeys")?.passed).toBe(
      false,
    );
    expect(preview?.calculatedReimbursementEur).toBeNull();
    // Remote-DB flow exceeded 5s under load; let it finish before fixture cleanup.
  }, 15_000);

  it("previews the same calculated reimbursement as submission without writing", async () => {
    await prepare();
    const before = await db.select().from(claims).where(eq(claims.id, claimId));
    const preview = await client.claims.previewSubmission({ partnershipId: own });
    if (!preview) throw new Error("Expected editable Claim preview");
    expect(preview.items).toHaveLength(7);
    expect(preview.items.every((item) => item.passed)).toBe(true);
    expect(preview.calculatedReimbursementEur).toBe("726.00");
    expect(await db.select().from(claims).where(eq(claims.id, claimId))).toEqual(
      before,
    );
    expect(
      await db.select().from(history).where(eq(history.claimId, claimId)),
    ).toEqual([]);
    expect((await submit()).reimbursementAmountEur).toBe(
      preview.calculatedReimbursementEur,
    );
  });

  it("itemizes missing checklist items and never partially submits", async () => {
    await db.delete(selections).where(eq(selections.partnershipId, own));
    await expect(submit()).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: {
        reason: "CLAIM_SUBMISSION_INCOMPLETE",
        issues: expect.arrayContaining([
          expect.objectContaining({
            id: "payoutAccountRequired",
            path: ["payoutAccount"],
          }),
          expect.objectContaining({ id: "entryRequired", path: ["entries"] }),
        ]),
      },
    });
    expect(
      (await db.select().from(claims).where(eq(claims.partnershipId, own)))[0]
        .status,
    ).toBe("in_preparation");
    // Scoped to this Claim: the shared dev database may hold unrelated history.
    expect(
      await db.select().from(history).where(eq(history.claimId, claimId)),
    ).toEqual([]);
  });

  it("derives a capped reimbursement from snapshot and locks all Partner writes with a history event", async () => {
    await prepare();
    const profiles =
      PARTICIPANT_TRANSPORT_EMISSION_PROFILES as unknown as string[];
    const configBands = TRAVEL_FUNDING_RULES.bands as unknown as {
      greenEur: number;
    }[];
    const original = configBands[2].greenEur;
    const index = profiles.indexOf("train");
    profiles.splice(index, 1);
    configBands[2].greenEur = 999;
    try {
      expect(await submit()).toMatchObject({
        status: "submitted",
        reimbursementAmountEur: "726.00",
      });
    } finally {
      profiles.splice(index, 0, "train");
      configBands[2].greenEur = original;
    }
    expect(
      await db.select().from(history).where(eq(history.claimId, claimId)),
    ).toMatchObject([
      {
        eventType: "submitted",
        actorUserId: actor,
        occurredAt: expect.any(Date),
      },
    ]);
    expect(await submit()).toMatchObject({
      status: "submitted",
      reimbursementAmountEur: "726.00",
    });
    await expect(
      client.claims.selectPayoutAccount({
        partnershipId: own,
        payoutAccountId: alternate,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      client.costs.save({
        partnershipId: own,
        transportProfile: "train",
        amountEur: "1.00",
        allocationMethod: "equal",
        allocations: [{ projectParticipantId: robin }],
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      client.journeys.save({
        partnershipId: own,
        projectParticipantId: third,
        origin: "X",
        destination: "Y",
        tripType: "one-way",
        erasmusDistanceKm: "800",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  }, 15_000);

  it("reports invalid frozen transport, missing evidence, journeys and relationship separately", async () => {
    const { train } = await prepare("100.00");
    await db.delete(journeys).where(eq(journeys.projectParticipantId, sam));
    // Deliberate invalid persisted state is under test; exact baseline/output cleanup runs afterEach.
    await db
      .update(snapshots)
      .set({ participantTransportProfiles: ["plane"] })
      .where(eq(snapshots.projectId, project));
    await db.delete(documents).where(eq(documents.id, proof));
    await expect(submit()).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: {
        reason: "CLAIM_SUBMISSION_INCOMPLETE",
        issues: expect.arrayContaining([
          expect.objectContaining({
            path: ["entries", train.id, "transportProfile"],
          }),
          expect.objectContaining({
            path: ["entries", train.id, "proofDocuments"],
          }),
          expect.objectContaining({ path: ["participations", sam, "journey"] }),
        ]),
      },
    });
  });

  it("rejects Hosting, Participant and other Partnership submission", async () => {
    await expect(
      client.claims.submit({ partnershipId: foreign }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    activeOrg = host;
    await expect(submit()).rejects.toMatchObject({ code: "FORBIDDEN" });
    activeOrg = partner;
    activeActor = participantUser;
    await expect(submit()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("itemizes missing allocations, journey fields and funding-band errors", async () => {
    const { train } = await prepare("100.00");
    await db
      .delete(allocations)
      .where(eq(allocations.travelCostEntryId, train.id));
    // Deliberate invalid persisted state is under test; exact baseline/output cleanup runs afterEach.
    await db
      .update(journeys)
      .set({ origin: "", destination: "", erasmusDistanceKm: "4000.00" })
      .where(eq(journeys.projectParticipantId, sam));
    await expect(submit()).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: {
        reason: "CLAIM_SUBMISSION_INCOMPLETE",
        issues: expect.arrayContaining([
          expect.objectContaining({ path: ["entries", train.id, "allocations"] }),
          expect.objectContaining({
            path: ["participations", sam, "journey", "origin"],
          }),
          expect.objectContaining({
            path: ["participations", sam, "journey", "destination"],
          }),
          expect.objectContaining({
            path: ["participations", sam, "fundingBand"],
          }),
        ]),
      },
    });
  });

  it("reports invalid allocation totals and cross-Partnership participation without a transition", async () => {
    const { train } = await prepare("100.00");
    // Deliberate invalid persisted state is under test; exact baseline/output cleanup runs afterEach.
    await db
      .update(allocations)
      .set({ projectParticipantId: outsider })
      .where(
        and(
          eq(allocations.travelCostEntryId, train.id),
          eq(allocations.projectParticipantId, robin),
        ),
      );
    // Deliberate invalid persisted state is under test; exact baseline/output cleanup runs afterEach.
    await db
      .update(entries)
      .set({ allocationMethod: "amount" })
      .where(eq(entries.id, train.id));
    // Deliberate invalid persisted state is under test; exact baseline/output cleanup runs afterEach.
    await db
      .update(allocations)
      .set({ amountEur: "1.00" })
      .where(eq(allocations.travelCostEntryId, train.id));
    await expect(submit()).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: {
        reason: "CLAIM_SUBMISSION_INCOMPLETE",
        issues: expect.arrayContaining([
          expect.objectContaining({ path: ["participations", outsider] }),
          expect.objectContaining({ path: ["entries", train.id, "allocations"] }),
        ]),
      },
    });
    expect(
      (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
    ).toBe("in_preparation");
  });

  it("pays exact costs below cap and reopens all Partner edits on correction requested", async () => {
    await prepare("100.01");
    expect(await submit()).toMatchObject({ reimbursementAmountEur: "101.01" });
    useScenario("correction");
    await prepare("100.01");
    expect(await client.claims.saveDraft({ partnershipId: own })).toMatchObject({
      status: "correction_requested",
    });
    await client.claims.selectPayoutAccount({
      partnershipId: own,
      payoutAccountId: alternate,
    });
    const correction = await client.costs.save({
      partnershipId: own,
      transportProfile: "train",
      amountEur: "1.00",
      allocationMethod: "equal",
      allocations: [{ projectParticipantId: robin }],
    });
    await client.costs.linkDocument({
      partnershipId: own,
      entryId: correction.id,
      proofDocumentId: proof,
    });
    expect(await submit()).toMatchObject({
      status: "submitted",
      reimbursementAmountEur: "102.01",
    });
    expect((await events()).map((event) => event.eventType)).toEqual([
      "submitted",
      "resubmitted",
    ]);
  });

  it("serializes payout selection against submission without half-locked selection", async () => {
    await prepare("100.00");
    const results = await Promise.allSettled([
      submit(),
      client.claims.selectPayoutAccount({
        partnershipId: own,
        payoutAccountId: alternate,
      }),
    ]);
    const selected = (
      await db.select().from(selections).where(eq(selections.partnershipId, own))
    )[0].payoutAccountId;
    expect(results[0].status).toBe("fulfilled");
    expect([account, alternate]).toContain(selected);
    expect(
      (await db.select().from(claims).where(eq(claims.partnershipId, own)))[0]
        .status,
    ).toBe("submitted");
    if (results[1].status === "rejected") expect(selected).toBe(account);
    await expect(
      client.claims.selectPayoutAccount({
        partnershipId: own,
        payoutAccountId: account,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

const review = (
  action: "requestCorrection" | "approve" | "reject" | "reopen",
  reason?: string,
) =>
  action === "requestCorrection" || action === "reject"
    ? client.claims[action]({ partnershipId: own, reason: reason ?? "Reason" })
    : client.claims[action]({ partnershipId: own });

async function asHost(userId: string = actor) {
  activeOrg = host;
  activeActor = userId;
}

async function submittedClaim() {
  await prepare("100.01");
  await submit();
  await asHost();
}

describe("Claim lock abuse", () => {
  it("rejects nulling a submitted Claim's saved reimbursement amount at the database", async () => {
    await submittedClaim();
    // The check constraint owns this invariant now: the corrupt state never
    // lands, so the retry path keeps its guard only as defense in depth.
    await expect(
      db
        .update(claims)
        .set({ reimbursementAmountEur: null })
        .where(eq(claims.id, claimId)),
    ).rejects.toThrow();
    const before = await events();
    activeOrg = partner;
    await expect(submit()).resolves.toMatchObject({ status: "submitted" });
    expect(await events()).toEqual(before);
  });

  it.each(["submitted", "approved", "rejected", "paid"] as const)(
    "%s blocks every Partner edit without changing Claim data or history",
    async (status) => {
      const { train } = await prepare("100.00");
      await submit();
      if (status !== "submitted") {
        await asHost();
        if (status === "rejected") await review("reject");
        else {
          const approved = await review("approve");
          if (status === "paid")
            await client.claims.markPaid({
              partnershipId: own,
              amountEur: approved.reimbursementAmountEur!,
            });
        }
        activeOrg = partner;
      }
      const before = {
        claim: await db.select().from(claims).where(eq(claims.id, claimId)),
        selection: await db
          .select()
          .from(selections)
          .where(eq(selections.partnershipId, own)),
        costs: await db
          .select()
          .from(entries)
          .where(eq(entries.claimId, claimId)),
        history: await db
          .select()
          .from(history)
          .where(eq(history.claimId, claimId)),
        journey: await db
          .select()
          .from(journeys)
          .where(eq(journeys.projectParticipantId, third)),
      };
      const attempts = [
        () => client.claims.saveDraft({ partnershipId: own }),
        () =>
          client.claims.selectPayoutAccount({
            partnershipId: own,
            payoutAccountId: alternate,
          }),
        () =>
          client.costs.save({
            partnershipId: own,
            entryId: train.id,
            transportProfile: "train",
            amountEur: "9.00",
            allocationMethod: "equal",
            allocations: [{ projectParticipantId: robin }],
          }),
        () =>
          client.costs.linkDocument({
            partnershipId: own,
            entryId: train.id,
            proofDocumentId: proof,
          }),
        () =>
          client.journeys.save({
            partnershipId: own,
            projectParticipantId: third,
            origin: "X",
            destination: "Y",
            tripType: "one-way",
            erasmusDistanceKm: "800",
          }),
      ];
      for (const attempt of attempts)
        await expect(attempt()).rejects.toMatchObject({
          code: "CONFLICT",
          message: expect.stringMatching(/locked|editable/i),
        });
      expect(
        await db.select().from(claims).where(eq(claims.id, claimId)),
      ).toEqual(before.claim);
      expect(
        await db
          .select()
          .from(selections)
          .where(eq(selections.partnershipId, own)),
      ).toEqual(before.selection);
      expect(
        await db.select().from(entries).where(eq(entries.claimId, claimId)),
      ).toEqual(before.costs);
      expect(
        await db.select().from(history).where(eq(history.claimId, claimId)),
      ).toEqual(before.history);
      expect(
        await db
          .select()
          .from(journeys)
          .where(eq(journeys.projectParticipantId, third)),
      ).toEqual(before.journey);
    },
  );
});

describe("Host Claim review", () => {
  it("reads submitted Claim cost, proof, payout and journey details for assigned Hosting reviewer only", async () => {
    await prepare();
    await submit();
    activeOrg = host;
    const details = await client.claims.getReviewDetails({ partnershipId: own });
    expect(details.reimbursementAmountEur).toBe("726.00");
    expect(details.payoutAccount).toMatchObject({ iban: expect.any(String) });
    expect(details.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allocations: expect.arrayContaining([
            expect.objectContaining({ participantName: expect.any(String) }),
          ]),
          documents: expect.arrayContaining([
            expect.objectContaining({ originalFileName: "proof.pdf" }),
          ]),
        }),
      ]),
    );
    expect(details.journeys.length).toBeGreaterThan(0);
    activeOrg = partner;
    await expect(
      client.claims.getReviewDetails({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    activeOrg = host;
    activeActor = participantUser;
    await expect(
      client.claims.getReviewDetails({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    activeActor = actor;
  });
  it.each([
    ["approve", "approved", "approved"],
    ["reject", "rejected", "rejected"],
    ["requestCorrection", "correction_requested", "correction_requested"],
  ] as const)(
    "retry %s records one %s decision",
    async (action, status, event) => {
      await submittedClaim();
      const [first, retry] = await Promise.all([review(action), review(action)]);
      expect(first.status).toBe(status);
      expect(retry).toEqual(first);
      expect(
        (
          await db.select().from(history).where(eq(history.claimId, claimId))
        ).filter((row) => row.eventType === event),
      ).toHaveLength(1);
    },
  );

  itWithFreshScenario(
    "concurrent reopen retries retain one reopened event",
    async () => {
      await submittedClaim();
      await review("reject");
      const [first, retry] = await Promise.all([
        review("reopen"),
        review("reopen"),
      ]);
      expect(retry).toEqual(first);
      expect(
        (await events()).filter((event) => event.eventType === "reopened"),
      ).toHaveLength(1);
    },
  );

  it("requires reasons, keeps rejected Claims readable and locked, and writes actor/time/history for every transition", async () => {
    await submittedClaim();
    await expect(
      client.claims.requestCorrection({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(review("requestCorrection", "  ")).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await review("requestCorrection", "  Fix proof  ")).toMatchObject({
      status: "correction_requested",
    });
    activeOrg = partner;
    await client.claims.selectPayoutAccount({
      partnershipId: own,
      payoutAccountId: alternate,
    });
    const change = await client.costs.save({
      partnershipId: own,
      transportProfile: "train",
      amountEur: "1.00",
      allocationMethod: "equal",
      allocations: [{ projectParticipantId: robin }],
    });
    await client.costs.linkDocument({
      partnershipId: own,
      entryId: change.id,
      proofDocumentId: proof,
    });
    await submit();
    await asHost();
    await expect(
      client.claims.reject({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(review("reject", "   ")).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await review("reject", "  Ineligible  ")).toMatchObject({
      status: "rejected",
    });
    activeOrg = partner;
    expect(await client.claims.getDraft({ partnershipId: own })).toMatchObject({
      status: "rejected",
    });
    expect(await client.claims.getHistory({ partnershipId: own })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          eventType: "rejected",
          reason: "Ineligible",
          actorUserId: actor,
          occurredAt: expect.any(Date),
        }),
      ]),
    );
    await expect(
      client.claims.saveDraft({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(submit()).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      client.claims.selectPayoutAccount({
        partnershipId: own,
        payoutAccountId: account,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await asHost();
    expect(await review("reopen")).toMatchObject({ status: "submitted" });
    expect(
      (await events()).map(({ eventType, reason, actorUserId, occurredAt }) => ({
        eventType,
        reason,
        actorUserId,
        occurredAt,
      })),
    ).toMatchObject([
      {
        eventType: "submitted",
        actorUserId: actor,
        occurredAt: expect.any(Date),
      },
      {
        eventType: "correction_requested",
        reason: "Fix proof",
        actorUserId: actor,
        occurredAt: expect.any(Date),
      },
      {
        eventType: "resubmitted",
        actorUserId: actor,
        occurredAt: expect.any(Date),
      },
      {
        eventType: "rejected",
        reason: "Ineligible",
        actorUserId: actor,
        occurredAt: expect.any(Date),
      },
      { eventType: "reopened", actorUserId: actor, occurredAt: expect.any(Date) },
    ]);
    activeOrg = partner;
    await expect(
      client.claims.saveDraft({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(submit()).rejects.toMatchObject({ code: "CONFLICT" });
  }, 15_000);

  it("names a missing scoped Claim instead of a review/payment state, while submit retains save-first400", async () => {
    await db.delete(claims).where(eq(claims.id, claimId));
    await asHost();
    for (const action of [
      "approve",
      "getReviewDetails",
      "markPaid",
      "correctPayment",
    ] as const) {
      await expect(
        client.claims[action]({
          partnershipId: own,
          amountEur: "101.01",
          reason: "Correction",
        }),
      ).rejects.toMatchObject({
        code: "NOT_FOUND",
        message: "Claim not found in scope.",
        data: { reason: "CLAIM_NOT_FOUND" },
      });
    }
    expect(await events()).toEqual([]);
    activeOrg = partner;
    await expect(submit()).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: { reason: "CLAIM_REQUIRED_FOR_SUBMISSION" },
    });
  });

  it("cannot approve incomplete or unsubmitted Claims, confirms submitted reimbursement and permanently locks Partner editing", async () => {
    await asHost();
    await expect(review("approve")).rejects.toMatchObject({
      code: "CONFLICT",
      data: { reason: "CLAIM_SUBMITTED_REQUIRED" },
    });
    activeOrg = partner;
    await prepare("100.01");
    await asHost();
    await expect(review("approve")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    // The check constraint rejects the corrupt state outright: a submitted
    // Claim without an amount can no longer be forced, even by direct write.
    await expect(
      db
        .update(claims)
        .set({ status: "submitted", reimbursementAmountEur: null })
        .where(eq(claims.id, claimId)),
    ).rejects.toThrow();
    // The Claim is still in_preparation, so approval still refuses as not-submitted.
    await expect(review("approve")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    activeOrg = partner;
    const submitted = await submit();
    await asHost();
    expect(await review("approve")).toMatchObject({
      status: "approved",
      reimbursementAmountEur: submitted.reimbursementAmountEur,
    });
    await expect(review("requestCorrection")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(review("reopen")).rejects.toMatchObject({ code: "CONFLICT" });
    activeOrg = partner;
    await expect(
      client.claims.saveDraft({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      client.costs.save({
        partnershipId: own,
        transportProfile: "train",
        amountEur: "1.00",
        allocationMethod: "equal",
        allocations: [{ projectParticipantId: robin }],
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      client.journeys.save({
        partnershipId: own,
        projectParticipantId: third,
        origin: "X",
        destination: "Y",
        tripType: "one-way",
        erasmusDistanceKm: "800",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await events()).map((event) => event.eventType)).toEqual([
      "submitted",
      "approved",
    ]);
  }, 15_000);

  it("denies reopen while paid and all transitions outside their source state", async () => {
    await submittedClaim();
    await expect(review("reopen")).rejects.toMatchObject({ code: "CONFLICT" });
    await review("reject");
    useScenario("paid");
    await expect(review("reopen")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(
      (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
    ).toBe("paid");
  }, 15_000);

  it("returns Project and Partner context only to authorized Hosting reviewers", async () => {
    useScenario("submitted");
    await asHost();
    expect(
      await client.claims.getReviewDetails({ partnershipId: own }),
    ).toMatchObject({
      projectName: "Seed Submission Project submitted",
      organizationName: "Seed Submission Partner Organization",
    });
    await asHost(SEED_IDS.user.submissionUser7);
    await expect(
      client.claims.getReviewDetails({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    activeOrg = partner;
    activeActor = actor;
    await expect(
      client.claims.getReviewDetails({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("enforces the Hosting role matrix on every review action and every Partnership", async () => {
    await submittedClaim();
    const actions = ["requestCorrection", "approve", "reject", "reopen"] as const;
    for (const userId of [
      SEED_IDS.user.submissionUser2,
      SEED_IDS.user.submissionUser4,
      SEED_IDS.user.submissionUser6,
    ] as const) {
      await asHost(userId);
      for (const action of actions) {
        const name = action === "reopen" ? "rejected" : "submitted";
        await restoreScenario(name);
        useScenario(name);
        expect(await review(action)).toMatchObject({
          status:
            action === "requestCorrection"
              ? "correction_requested"
              : action === "reopen"
                ? "submitted"
                : action === "approve"
                  ? "approved"
                  : "rejected",
        });
      }
    }
    await asHost(SEED_IDS.user.submissionUser8);
    for (const action of actions) {
      useScenario(action === "reopen" ? "rejected" : "submitted");
      await expect(review(action)).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    for (const userId of [
      SEED_IDS.user.submissionUser9,
      SEED_IDS.user.submissionUser7,
    ] as const) {
      await asHost(userId);
      for (const action of actions) {
        useScenario(action === "reopen" ? "rejected" : "submitted");
        await expect(review(action)).rejects.toMatchObject({ code: "FORBIDDEN" });
      }
    }
    await asHost(SEED_IDS.user.submissionUser9);
    for (const action of actions) {
      useScenario(action === "reopen" ? "rejected" : "submitted");
      await expect(review(action)).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    for (const org of [partner, other]) {
      activeOrg = org;
      activeActor = actor;
      for (const action of actions)
        await expect(review(action)).rejects.toMatchObject(
          org === other
            ? {
                code: "NOT_FOUND",
                message: "Project Partnership not found in scope.",
                data: { reason: "PROJECT_PARTNERSHIP_NOT_FOUND" },
              }
            : {
                code: "FORBIDDEN",
                message: "Only Hosting staff may review Claims.",
              },
        );
      await expect(
        client.claims.getHistory({ partnershipId: foreign }),
      ).rejects.toMatchObject(
        org === other
          ? {
              code: "FORBIDDEN",
              message:
                "You need staff access in the Partner or an assignment to this Project Partnership.",
              data: { reason: "PARTNER_COORDINATION_REQUIRED" },
            }
          : {
              code: "NOT_FOUND",
              message: "Project Partnership not found in scope.",
              data: { reason: "PROJECT_PARTNERSHIP_NOT_FOUND" },
            },
      );
    }
    activeOrg = partner;
    activeActor = participantUser;
    for (const action of actions)
      await expect(review(action)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      client.claims.getHistory({ partnershipId: own }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await asHost();
    for (const action of actions)
      await expect(
        client.claims[action]({ partnershipId: foreign, reason: "Reason" }),
      ).rejects.toMatchObject({
        code: "NOT_FOUND",
        data: { reason: "CLAIM_NOT_FOUND" },
      });
  }, 15_000);
});

const markPaid = (amountEur: string) =>
  client.claims.markPaid({ partnershipId: own, amountEur });
const correctPayment = (reason?: string) =>
  client.claims.correctPayment({ partnershipId: own, reason: reason ?? "" });
const events = () =>
  db
    .select()
    .from(history)
    .where(eq(history.claimId, claimId))
    .orderBy(asc(history.occurredAt));

async function approvedClaim() {
  await submittedClaim();
  const approved = await review("approve");
  return approved.reimbursementAmountEur!;
}

describe("Claim payment recording", () => {
  it("concurrent confirmed payment retries record one paid event", async () => {
    const reimbursement = await approvedClaim();
    const [first, retry] = await Promise.all([
      markPaid(reimbursement),
      markPaid(reimbursement),
    ]);
    expect(retry).toEqual(first);
    expect(
      (await events()).filter((event) => event.eventType === "paid"),
    ).toHaveLength(1);
  });

  itWithFreshScenario(
    "correction against a concurrent payment attempt cannot unlock or partially pay",
    async () => {
      const reimbursement = await approvedClaim();
      const [payment, correction] = await Promise.allSettled([
        markPaid(reimbursement),
        review("requestCorrection", "Change payout"),
      ]);
      expect(payment.status).toBe("fulfilled");
      expect(correction).toMatchObject({
        status: "rejected",
        reason: { code: "CONFLICT" },
      });
      expect(
        (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
      ).toBe("paid");
      expect((await events()).map((event) => event.eventType)).toEqual([
        "submitted",
        "approved",
        "paid",
      ]);
      activeOrg = partner;
      await expect(
        client.claims.selectPayoutAccount({
          partnershipId: own,
          payoutAccountId: alternate,
        }),
      ).rejects.toMatchObject({ code: "CONFLICT" });
    },
  );
  itWithFreshScenario(
    "payment attempt against a concurrent correction request fails without a paid event",
    async () => {
      await submittedClaim();
      const [payment, correction] = await Promise.allSettled([
        markPaid("101.01"),
        review("requestCorrection", "Correct evidence"),
      ]);
      expect(payment).toMatchObject({
        status: "rejected",
        reason: { code: "CONFLICT" },
      });
      expect(correction.status).toBe("fulfilled");
      expect(
        (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
      ).toBe("correction_requested");
      expect((await events()).map((event) => event.eventType)).toEqual([
        "submitted",
        "correction_requested",
      ]);
    },
  );

  it("rejects unpaid drafts, submissions and rejections without writing history", async () => {
    await asHost();
    await expect(markPaid("101.01")).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Claim must be approved to record payment.",
      data: { reason: "CLAIM_APPROVAL_REQUIRED" },
    });
    expect(await events()).toEqual([]);
    activeOrg = partner;
    await submittedClaim();
    await expect(markPaid("101.01")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await review("reject", "Not eligible");
    const before = await events();
    await expect(markPaid("101.01")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(
      (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
    ).toBe("rejected");
    expect(await events()).toEqual(before);
    // Remote-DB flow exceeded 5s under load; let it finish before fixture cleanup.
  }, 15_000);

  it("rejects partial, excessive and invalid transfer amounts without changing an approved Claim", async () => {
    const reimbursement = await approvedClaim();
    expect(reimbursement).toBe("101.01");
    const before = await events();
    for (const amount of ["101.00", "101.02", "101.001", "0.00"]) {
      await expect(markPaid(amount)).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
    expect(
      (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
    ).toBe("approved");
    expect(await events()).toEqual(before);
  });

  it("records one full confirmed transfer once, keeps approval separate, and locks payout selection", async () => {
    const reimbursement = await approvedClaim();
    expect(
      (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
    ).toBe("approved");
    activeOrg = partner;
    await expect(
      client.claims.selectPayoutAccount({
        partnershipId: own,
        payoutAccountId: alternate,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await asHost();
    expect(await markPaid(reimbursement)).toMatchObject({
      status: "paid",
      reimbursementAmountEur: reimbursement,
    });
    expect(await markPaid(reimbursement)).toMatchObject({ status: "paid" });
    await expect(markPaid("1.00")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(
      (await events()).map(({ eventType, actorUserId, occurredAt }) => ({
        eventType,
        actorUserId,
        occurredAt,
      })),
    ).toMatchObject([
      {
        eventType: "submitted",
        actorUserId: actor,
        occurredAt: expect.any(Date),
      },
      { eventType: "approved", actorUserId: actor, occurredAt: expect.any(Date) },
      { eventType: "paid", actorUserId: actor, occurredAt: expect.any(Date) },
    ]);
    activeOrg = partner;
    await expect(
      client.claims.selectPayoutAccount({
        partnershipId: own,
        payoutAccountId: alternate,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    // Remote-DB flow exceeded 5s under load; let it finish before fixture cleanup.
  }, 15_000);

  itWithFreshScenario(
    "concurrent paid-flag correction retries retain one correction event",
    async () => {
      const reimbursement = await approvedClaim();
      await markPaid(reimbursement);
      const [first, retry] = await Promise.all([
        correctPayment("Transfer never sent"),
        correctPayment("Transfer never sent"),
      ]);
      expect(retry).toEqual(first);
      expect(
        (await events()).filter(
          (event) => event.eventType === "payment_corrected",
        ),
      ).toHaveLength(1);
    },
  );

  it("corrects only a paid flag with a required reason, retaining both history events", async () => {
    const reimbursement = await approvedClaim();
    await expect(correctPayment("Premature mark")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await markPaid(reimbursement);
    const before = await events();
    await expect(correctPayment()).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(correctPayment("  ")).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await events()).toEqual(before);
    expect(await correctPayment("  Transfer never sent  ")).toMatchObject({
      status: "approved",
      reimbursementAmountEur: reimbursement,
    });
    await expect(correctPayment("Again")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(
      (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
    ).toBe("approved");
    expect(await client.claims.getHistory({ partnershipId: own })).toMatchObject([
      { eventType: "submitted" },
      { eventType: "approved" },
      { eventType: "paid", actorUserId: actor, occurredAt: expect.any(Date) },
      {
        eventType: "payment_corrected",
        reason: "Transfer never sent",
        actorUserId: actor,
        occurredAt: expect.any(Date),
      },
    ]);
    activeOrg = partner;
    await expect(
      client.claims.selectPayoutAccount({
        partnershipId: own,
        payoutAccountId: alternate,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    // Remote-DB flow exceeded 5s under load; let it finish before fixture cleanup.
  }, 15_000);

  it("limits payment actions to Hosting owners, admins and assigned coordinators", async () => {
    const reimbursement = await approvedClaim();
    for (const userId of [
      SEED_IDS.user.submissionUser2,
      SEED_IDS.user.submissionUser4,
      SEED_IDS.user.submissionUser6,
    ] as const) {
      await asHost(userId);
      await markPaid(reimbursement);
      await correctPayment("Incorrect flag");
    }
    await asHost(SEED_IDS.user.submissionUser9);
    await expect(markPaid(reimbursement)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    useScenario("paid");
    await expect(correctPayment("Incorrect flag")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    for (const org of [partner, other]) {
      activeOrg = org;
      activeActor = actor;
      await expect(markPaid(reimbursement)).rejects.toMatchObject(
        org === other
          ? {
              code: "NOT_FOUND",
              message: "Project Partnership not found in scope.",
              data: { reason: "PROJECT_PARTNERSHIP_NOT_FOUND" },
            }
          : {
              code: "FORBIDDEN",
              message: "Only Hosting staff may record payment.",
            },
      );
      await expect(correctPayment("Incorrect flag")).rejects.toMatchObject(
        org === other
          ? {
              code: "NOT_FOUND",
              message: "Project Partnership not found in scope.",
              data: { reason: "PROJECT_PARTNERSHIP_NOT_FOUND" },
            }
          : {
              code: "FORBIDDEN",
              message: "Only Hosting staff may correct payment.",
            },
      );
    }
  });
});

describe("Claim competing writes", () => {
  const saveUnprovedCost = () =>
    client.costs.save({
      partnershipId: own,
      transportProfile: "train",
      amountEur: "5.00",
      allocationMethod: "equal",
      allocations: [{ projectParticipantId: robin }],
    });

  const notEditable = {
    code: "CONFLICT",
    data: { reason: "CLAIM_NOT_EDITABLE" },
  };
  const missingProof = (entryId: string) => ({
    code: "BAD_REQUEST",
    data: {
      reason: "CLAIM_SUBMISSION_INCOMPLETE",
      issues: [
        {
          id: "proofDocumentRequired",
          path: ["entries", entryId, "proofDocuments"],
        },
      ],
    },
  });
  const submittedClaimState = () => ({
    id: claimId,
    status: "submitted",
    reimbursementAmountEur: "101.00",
  });
  const readClaim = () =>
    db.select().from(claims).where(eq(claims.partnershipId, own));

  async function readCosts() {
    const costs = await db
      .select()
      .from(entries)
      .where(eq(entries.claimId, claimId))
      .orderBy(asc(entries.id));
    const ids = costs.map(({ id }) => id);
    const [shares, links] = await Promise.all([
      db
        .select()
        .from(allocations)
        .where(inArray(allocations.travelCostEntryId, ids))
        .orderBy(
          asc(allocations.travelCostEntryId),
          asc(allocations.projectParticipantId),
        ),
      db
        .select()
        .from(proofLinks)
        .where(inArray(proofLinks.travelCostEntryId, ids))
        .orderBy(
          asc(proofLinks.travelCostEntryId),
          asc(proofLinks.proofDocumentId),
        ),
    ]);
    return { costs, shares, links };
  }

  async function prepareCosts() {
    const { train, plane } = await prepare("100.00");
    const before = await readCosts();
    expect(before.costs).toHaveLength(2);
    expect(before.costs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: train.id,
          transportProfile: "train",
          amountEur: "100.00",
          allocationMethod: "equal",
        }),
        expect.objectContaining({
          id: plane.id,
          transportProfile: "plane",
          amountEur: "1.00",
          allocationMethod: "amount",
        }),
      ]),
    );
    expect(before.shares).toHaveLength(3);
    expect(before.shares).toEqual(
      expect.arrayContaining([
        {
          travelCostEntryId: train.id,
          projectParticipantId: robin,
          percentage: null,
          amountEur: null,
        },
        {
          travelCostEntryId: train.id,
          projectParticipantId: sam,
          percentage: null,
          amountEur: null,
        },
        {
          travelCostEntryId: plane.id,
          projectParticipantId: sam,
          percentage: null,
          amountEur: "1.00",
        },
      ]),
    );
    expect(before.links).toHaveLength(2);
    expect(before.links).toEqual(
      expect.arrayContaining([
        { travelCostEntryId: train.id, proofDocumentId: proof },
        { travelCostEntryId: plane.id, proofDocumentId: proof },
      ]),
    );
    return before;
  }

  async function expectSubmissionWon(
    before: Awaited<ReturnType<typeof readCosts>>,
  ) {
    expect(await readClaim()).toMatchObject([submittedClaimState()]);
    expect(await events()).toMatchObject([
      { claimId, eventType: "submitted", actorUserId: actor },
    ]);
    expect(await readCosts()).toEqual(before);
  }

  async function expectSaveWon(
    before: Awaited<ReturnType<typeof readCosts>>,
    savedId: string,
  ) {
    expect(await readClaim()).toMatchObject([
      { id: claimId, status: "in_preparation", reimbursementAmountEur: null },
    ]);
    expect(await events()).toEqual([]);
    const { costs, shares, links } = await readCosts();
    expect(costs.filter(({ id }) => id !== savedId)).toEqual(before.costs);
    expect(costs.filter(({ id }) => id === savedId)).toMatchObject([
      {
        id: savedId,
        claimId,
        transportProfile: "train",
        amountEur: "5.00",
        allocationMethod: "equal",
      },
    ]);
    expect(
      shares.filter(({ travelCostEntryId }) => travelCostEntryId !== savedId),
    ).toEqual(before.shares);
    expect(
      shares.filter(({ travelCostEntryId }) => travelCostEntryId === savedId),
    ).toEqual([
      {
        travelCostEntryId: savedId,
        projectParticipantId: robin,
        percentage: null,
        amountEur: null,
      },
    ]);
    expect(links).toEqual(before.links);
    const listed = await client.costs.list({ partnershipId: own });
    expect(listed.entries.find(({ id }) => id === savedId)).toMatchObject({
      allocations: [
        { projectParticipantId: robin, percentage: null, amountEur: "5.00" },
      ],
      proofDocumentIds: [],
    });
  }

  itWithFreshScenario(
    "serial submit before cost save preserves the submitted Claim and refuses the save",
    async () => {
      const before = await prepareCosts();
      expect(await submit()).toEqual(submittedClaimState());
      await expect(saveUnprovedCost()).rejects.toMatchObject(notEditable);
      await expectSubmissionWon(before);
    },
    15_000,
  );

  itWithFreshScenario(
    "serial cost save before submit keeps the Claim editable and requires proof for the new entry",
    async () => {
      const before = await prepareCosts();
      const saved = await saveUnprovedCost();
      await expect(submit()).rejects.toMatchObject(missingProof(saved.id));
      await expectSaveWon(before, saved.id);
    },
    15_000,
  );

  itWithFreshScenario(
    "a Partner cost edit racing submission cannot half-submit the Claim",
    async () => {
      const before = await prepareCosts();
      const [submission, saved] = await Promise.allSettled([
        submit(),
        saveUnprovedCost(),
      ]);
      if (submission.status === "fulfilled") {
        expect(submission.value).toEqual(submittedClaimState());
        expect(saved).toMatchObject({ status: "rejected", reason: notEditable });
        await expectSubmissionWon(before);
      } else {
        if (saved.status !== "fulfilled") throw saved.reason;
        expect(submission.reason).toMatchObject(missingProof(saved.value.id));
        await expectSaveWon(before, saved.value.id);
      }
    },
    15_000,
  );

  itWithFreshScenario(
    "a Partner journey correction racing submission leaves one submitted Claim",
    async () => {
      await prepare("100.00");
      const [submission, corrected] = await Promise.allSettled([
        submit(),
        client.journeys.update({
          partnershipId: own,
          projectParticipantId: robin,
          origin: "Berlin Hbf",
          destination: "Riga",
          tripType: "round-trip",
          erasmusDistanceKm: "850.25",
        }),
      ]);
      // The correction keeps the checklist complete, so submission always
      // succeeds even when the correction wins the lock first.
      expect(submission).toMatchObject({
        status: "fulfilled",
        value: { status: "submitted" },
      });
      expect(
        (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
      ).toBe("submitted");
      expect(
        (await events()).filter((event) =>
          ["submitted", "resubmitted"].includes(event.eventType),
        ),
      ).toHaveLength(1);
      if (corrected.status === "fulfilled") {
        expect(corrected.value).toMatchObject({ origin: "Berlin Hbf" });
      } else {
        // Submission won the Claim lock: the correction is safely refused.
        expect(corrected).toMatchObject({
          status: "rejected",
          reason: { code: "CONFLICT" },
        });
      }
      // Remote-DB flow exceeded 5s under load; let it finish before fixture cleanup.
    },
    15_000,
  );

  itWithFreshScenario(
    "conflicting Hosting reviews leave exactly one decision",
    async () => {
      await submittedClaim();
      const [first, second] = await Promise.allSettled([
        review("approve"),
        review("reject"),
      ]);
      // Exactly one decision wins the Claim lock; the other finds the Claim
      // outside submitted and is safely refused.
      const loserRefusal = {
        status: "rejected",
        reason: {
          code: "CONFLICT",
          data: { reason: "CLAIM_SUBMITTED_REQUIRED" },
        },
      };
      const winner =
        first.status === "fulfilled" ? first.value.status : "rejected";
      expect(first.status === "fulfilled" ? second : first).toMatchObject(
        loserRefusal,
      );
      expect(second.status === "fulfilled" ? first : second).toMatchObject(
        loserRefusal,
      );
      expect(winner).toMatch(/^(approved|rejected)$/);
      expect(
        (await db.select().from(claims).where(eq(claims.id, claimId)))[0].status,
      ).toBe(winner);
      expect(
        (await events()).filter((event) =>
          ["approved", "rejected"].includes(event.eventType),
        ),
      ).toHaveLength(1);
      // Remote-DB flow exceeded 5s under load; let it finish before fixture cleanup.
    },
    15_000,
  );

  itWithFreshScenario(
    "approval racing payment records at most one full transfer",
    async () => {
      await prepare("100.00");
      await submit();
      const [saved] = await db
        .select({ reimbursementAmountEur: claims.reimbursementAmountEur })
        .from(claims)
        .where(eq(claims.id, claimId));
      const reimbursement = saved.reimbursementAmountEur!;
      await asHost();
      const [approval, payment] = await Promise.allSettled([
        review("approve"),
        markPaid(reimbursement),
      ]);
      // Approval only commits from submitted, which payment cannot change, so
      // approval always succeeds while payment either waits for it or refuses.
      expect(approval).toMatchObject({
        status: "fulfilled",
        value: { status: "approved", reimbursementAmountEur: reimbursement },
      });
      const [claim] = await db
        .select()
        .from(claims)
        .where(eq(claims.id, claimId));
      const types = (await events()).map((event) => event.eventType);
      if (payment.status === "fulfilled") {
        expect(payment.value).toMatchObject({
          status: "paid",
          reimbursementAmountEur: reimbursement,
        });
        expect(claim.status).toBe("paid");
        // Approval and payment land in the same instant, so only the set
        // of events is stable here, not their timestamp order.
        expect([...types].sort()).toEqual(["approved", "paid", "submitted"]);
      } else {
        // Payment lost the race before approval: approval is required first.
        expect(payment).toMatchObject({
          status: "rejected",
          reason: {
            code: "CONFLICT",
            data: { reason: "CLAIM_APPROVAL_REQUIRED" },
          },
        });
        expect(claim.status).toBe("approved");
        expect(types).toEqual(["submitted", "approved"]);
      }
      // No partial transfer is ever recorded: the amount always equals approval.
      expect(claim.reimbursementAmountEur).toBe(reimbursement);
      // Remote-DB flow exceeded 5s under load; let it finish before fixture cleanup.
    },
    15_000,
  );
});
