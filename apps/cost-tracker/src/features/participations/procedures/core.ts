import "server-only";
import { EU_COUNTRY_CODES } from "@greendex/config/eu-countries";
import { db } from "@greendex/database";
import {
  costAllocationsTable as allocations,
  duplicateReviewTasksTable as reviewTasks,
  member,
  organization,
  partnerCoordinatorAssignmentsTable as coordinatorAssignments,
  participantAgreementAcceptancesTable as acceptances,
  participantEntryTokensTable as entryTokens,
  participantJourneysTable as journeys,
  participantProfilesTable as profiles,
  projectPartnerOrganizationsTable as partnerships,
  projectParticipantsTable as participants,
  projectsTable as projects,
  user,
} from "@greendex/database/schema";
import { openapi } from "@orpc/openapi";
import {
  and,
  asc,
  count,
  eq,
  exists,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";

import { isPartnerEditLocked } from "@/features/claims/claim-lifecycle";
import { lockClaimScope } from "@/features/claims/procedures/claim-locks";
import { memberHasParticipantAccess } from "@/features/organizations/roles";
import {
  CURRENT_PARTICIPANT_AGREEMENT_VERSION,
  isPublishedAgreement,
  type ParticipantAgreementVersion,
} from "@/features/participant-onboarding/participant-agreement";
import {
  isPartnerCoordinatorAssigned,
  requirePartnerScopeAuthority,
} from "@/features/participant-onboarding/procedures/participant-entry";
import {
  groupHostedParticipants,
  type HostedParticipantRow,
} from "@/features/participations/hosted-participant-report";
import { ProjectParticipationIdSchema } from "@/features/participations/validation-schemas";
import { requirePartnerCoordination } from "@/features/partnerships/procedures/coordination";
import { ProjectPartnershipIdSchema } from "@/features/partnerships/validation-schemas";
import { requireHostCoordination } from "@/features/projects/procedures/coordination";
import { ProjectDetailInputSchema } from "@/features/projects/validation-schemas";
import { UserIdSchema } from "@/features/user-settings/validation-schemas";
import {
  createSituationErrors,
  type ScopeErrorConstructors,
} from "@/lib/orpc/errors";
import { authorized } from "@/lib/orpc/middleware";

const participation = z.object({
  id: z.string(),
  projectId: z.string(),
  representedOrganizationId: z.string(),
  displayName: z.string(),
  email: z.string().nullable(),
  userId: z.string().nullable(),
  country: z.string().nullable(),
});
const selected = {
  id: participants.id,
  projectId: participants.projectId,
  representedOrganizationId: participants.representedOrganizationId,
  displayName: participants.displayName,
  email: participants.email,
  userId: participants.userId,
  country: participants.country,
};
/**
 * Non-secret Project Partnership scope a procedure reports to the browser, which
 * evaluates the shared policy with it and authorizes nothing on its own (ADR-0014).
 */
const scopeContext = z.object({
  userId: z.string(),
  partnerOrganizationId: z.string(),
  hostOrganizationId: z.string(),
  assignedCoordinator: z.boolean(),
});
const scopeInput = z.object({ partnershipId: ProjectPartnershipIdSchema });
const rowInput = scopeInput.extend({ id: ProjectParticipationIdSchema });

/**
 * The Hosting Participant view (ADR-0016): one group per
 * represented Partner Organization, carrying only counts and read-only
 * Participant data. It carries no edit, invitation or removal capability.
 */
const hostedReportParticipant = z.object({
  id: z.string(),
  displayName: z.string(),
  email: z.string().nullable(),
  country: z.string().nullable(),
  agreement: z.enum(["completed", "pending"]),
});
const hostedReport = z.object({
  projectId: z.string(),
  agreement: z.object({
    versionId: z.string(),
    published: z.boolean(),
  }),
  organizations: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      country: z.string().nullable(),
      participantCount: z.number().int().nonnegative(),
      completedCount: z.number().int().nonnegative(),
      pendingCount: z.number().int().nonnegative(),
      participants: z.array(hostedReportParticipant),
    }),
  ),
});

function postgresCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  if ("code" in error && typeof error.code === "string") return error.code;
  if ("cause" in error) return postgresCode(error.cause);
}

const partnershipPeople = z.object({
  projectId: z.string(),
  projectName: z.string(),
  projectArchived: z.boolean(),
  organizationNames: z.object({ host: z.string(), partner: z.string() }),
  participations: z.array(participation),
  entryContext: scopeContext,
});

async function requireParticipationWorkspace(
  partnershipId: string,
  userId: string,
  activeOrganizationId: string | null | undefined,
  errors: ScopeErrorConstructors,
) {
  const scope = await requirePartnerCoordination(
    partnershipId,
    userId,
    activeOrganizationId,
    errors,
  );
  if (scope.partnerId !== activeOrganizationId)
    throw createSituationErrors(errors).partnerCoordinationRequired();
  return scope;
}

async function readPartnershipPeople(
  scope: Awaited<ReturnType<typeof requirePartnerCoordination>>,
  partnershipId: string,
  userId: string,
) {
  const [rows, [project], organizations, assignedCoordinator] = await Promise.all(
    [
      db
        .select(selected)
        .from(participants)
        .where(
          and(
            eq(participants.projectId, scope.projectId),
            eq(participants.representedOrganizationId, scope.partnerId),
            isNull(participants.mergedIntoParticipantId),
          ),
        ),
      db
        .select({ name: projects.name })
        .from(projects)
        .where(eq(projects.id, scope.projectId))
        .limit(1),
      db
        .select({ id: organization.id, name: organization.name })
        .from(organization)
        .where(inArray(organization.id, [scope.hostId, scope.partnerId])),
      isPartnerCoordinatorAssigned(userId, partnershipId),
    ],
  );
  return {
    projectId: scope.projectId,
    projectName: project?.name ?? "",
    projectArchived: scope.projectArchived,
    organizationNames: {
      host: organizations.find((item) => item.id === scope.hostId)?.name ?? "",
      partner:
        organizations.find((item) => item.id === scope.partnerId)?.name ?? "",
    },
    participations: rows,
    entryContext: {
      userId,
      partnerOrganizationId: scope.partnerId,
      hostOrganizationId: scope.hostId,
      assignedCoordinator,
    },
  };
}

export function createParticipationProcedures(
  currentAgreement: () => ParticipantAgreementVersion = () =>
    CURRENT_PARTICIPANT_AGREEMENT_VERSION,
) {
  const workspaceAccess = authorized
    .input(scopeInput.extend({ id: ProjectParticipationIdSchema.optional() }))
    .output(z.object({ allowed: z.boolean() }))
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "Check participation workspace access",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const [partnership] = await db
        .select({
          projectId: partnerships.projectId,
          partnerId: partnerships.organizationId,
        })
        .from(partnerships)
        .where(eq(partnerships.id, input.partnershipId))
        .limit(1);
      if (!partnership) throw createSituationErrors(errors).partnershipNotFound();
      if (input.id) {
        const [row] = await db
          .select({ id: participants.id })
          .from(participants)
          .where(
            and(
              eq(participants.id, input.id),
              eq(participants.projectId, partnership.projectId),
              eq(participants.representedOrganizationId, partnership.partnerId),
              isNull(participants.mergedIntoParticipantId),
            ),
          )
          .limit(1);
        if (!row) throw createSituationErrors(errors).participationNotFound();
      }
      try {
        await requireParticipationWorkspace(
          input.partnershipId,
          context.user.id,
          context.session.activeOrganizationId,
          errors,
        );
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "NOT_FOUND"
        )
          throw createSituationErrors(errors).partnerCoordinationRequired();
        throw error;
      }
      return { allowed: true };
    });

  const listForClaim = authorized
    .input(scopeInput)
    .output(partnershipPeople)
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "List participating people for a Claim",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const scope = await requirePartnerCoordination(
        input.partnershipId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
      );
      return readPartnershipPeople(scope, input.partnershipId, context.user.id);
    });

  const listPartnership = authorized
    .input(scopeInput)
    .output(
      partnershipPeople.extend({
        organizerCount: z.number().int().nonnegative().nullable(),
        invitations: z.array(
          z.object({
            invitationId: z.string(),
            email: z.string(),
            status: z.string(),
          }),
        ),
        registrationLinks: z.array(
          z.object({ id: z.string(), enabled: z.boolean() }),
        ),
      }),
    )
    .meta(
      openapi({
        tags: ["Participations"],
        summary:
          "List participations, invitations and entry links of a partnership",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const scope = await requireParticipationWorkspace(
        input.partnershipId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
      );
      const [people, issued, organizerCount] = await Promise.all([
        readPartnershipPeople(scope, input.partnershipId, context.user.id),
        db
          .select({
            id: entryTokens.id,
            email: entryTokens.email,
            status: entryTokens.status,
          })
          .from(entryTokens)
          .where(eq(entryTokens.partnershipId, input.partnershipId)),
        scope.organizationManager
          ? db
              .select({ value: count() })
              .from(coordinatorAssignments)
              .where(
                eq(coordinatorAssignments.partnershipId, input.partnershipId),
              )
              .then(([row]) => row!.value)
          : Promise.resolve(null),
      ]);
      return {
        ...people,
        organizerCount,
        invitations: issued.flatMap(({ id, email, status }) =>
          email === null ? [] : [{ invitationId: id, email, status }],
        ),
        registrationLinks: issued.flatMap(({ id, email, status }) =>
          email === null ? [{ id, enabled: status === "pending" }] : [],
        ),
      };
    });

  const get = authorized
    .input(rowInput)
    .output(
      z.object({
        projectId: z.string(),
        projectName: z.string(),
        projectArchived: z.boolean(),
        participation: participation,
        correctionContext: scopeContext,
      }),
    )
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "Get a single participation with correction context",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const scope = await requireParticipationWorkspace(
        input.partnershipId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
      );
      const [row] = await db
        .select({ ...selected, projectName: projects.name })
        .from(participants)
        .innerJoin(projects, eq(projects.id, participants.projectId))
        .where(
          and(
            eq(participants.id, input.id),
            eq(participants.projectId, scope.projectId),
            eq(participants.representedOrganizationId, scope.partnerId),
            isNull(participants.mergedIntoParticipantId),
          ),
        )
        .limit(1);
      if (!row) throw createSituationErrors(errors).participationNotFound();
      const { projectName, ...details } = row;
      return {
        projectId: details.projectId,
        projectName,
        projectArchived: scope.projectArchived,
        participation: details,
        correctionContext: {
          userId: context.user.id,
          partnerOrganizationId: scope.partnerId,
          hostOrganizationId: scope.hostId,
          assignedCoordinator: await isPartnerCoordinatorAssigned(
            context.user.id,
            input.partnershipId,
          ),
        },
      };
    });

  const searchOnboarded = authorized
    .input(scopeInput.extend({ search: z.string().trim().min(1).max(128) }))
    .output(z.array(z.object({ id: z.string(), name: z.string() })).max(20))
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "Search onboarded participants by name",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const scope = await requirePartnerCoordination(
        input.partnershipId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
      );
      if (scope.partnerId !== context.session.activeOrganizationId)
        throw createSituationErrors(errors).partnerParticipantSearchRequired();
      const agreement = currentAgreement();
      if (!isPublishedAgreement(agreement))
        throw createSituationErrors(errors).agreementUnavailable();
      const escaped = input.search.replace(/[\\%_]/g, "\\$&");
      const pattern = `%${escaped}%`;
      return db
        .select({ id: user.id, name: profiles.fullName })
        .from(user)
        .innerJoin(profiles, eq(profiles.userId, user.id))
        .innerJoin(
          acceptances,
          and(
            eq(acceptances.userId, user.id),
            eq(acceptances.version, agreement.id),
            eq(acceptances.contentHash, agreement.contentHash),
          ),
        )
        .innerJoin(
          member,
          and(
            eq(member.userId, user.id),
            eq(member.organizationId, scope.hostId),
          ),
        )
        .where(
          and(
            eq(user.emailVerified, true),
            memberHasParticipantAccess(member.role),
            or(
              sql`lower(${user.id}) like lower(${pattern}) escape '\\'`,
              sql`lower(${user.email}) like lower(${pattern}) escape '\\'`,
              sql`lower(${profiles.fullName}) like lower(${pattern}) escape '\\'`,
            ),
          ),
        )
        .orderBy(asc(profiles.fullName), asc(user.id))
        .limit(20);
    });

  const create = authorized
    .input(scopeInput.extend({ userId: UserIdSchema }))
    .output(participation)
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "Register a participation for a user",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const scope = await requirePartnerCoordination(
        input.partnershipId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
      );
      if (scope.partnerId !== context.session.activeOrganizationId)
        throw createSituationErrors(errors).partnerParticipationCreateRequired();
      const agreement = currentAgreement();
      if (!isPublishedAgreement(agreement))
        throw createSituationErrors(errors).agreementUnavailable();
      try {
        const outcome = await db.transaction(async (tx) => {
          // Shared lock order: the Partnership's Claim state guards this write.
          const { claim } = await lockClaimScope(
            tx,
            {
              projectId: scope.projectId,
              partnershipId: input.partnershipId,
              partnerOrganizationId: scope.partnerId,
            },
            errors,
            "partnership",
          );
          if (claim && isPartnerEditLocked(claim.status))
            throw createSituationErrors(errors).participationCreateLocked();
          const [candidate] = await tx
            .select({
              id: user.id,
              email: user.email,
              emailVerified: user.emailVerified,
              name: profiles.fullName,
            })
            .from(user)
            .innerJoin(profiles, eq(profiles.userId, user.id))
            .innerJoin(
              acceptances,
              and(
                eq(acceptances.userId, user.id),
                eq(acceptances.version, agreement.id),
                eq(acceptances.contentHash, agreement.contentHash),
              ),
            )
            .innerJoin(
              member,
              and(
                eq(member.userId, user.id),
                eq(member.organizationId, scope.hostId),
              ),
            )
            .where(
              and(
                eq(user.id, input.userId),
                eq(user.emailVerified, true),
                memberHasParticipantAccess(member.role),
              ),
            )
            .limit(1);
          if (!candidate)
            throw createSituationErrors(errors).eligibleParticipantRequired();
          const email = candidate.email.trim().toLowerCase();
          const [duplicate] = await tx
            .select({ id: participants.id })
            .from(participants)
            .leftJoin(user, eq(user.id, participants.userId))
            .where(
              and(
                eq(participants.projectId, scope.projectId),
                isNull(participants.mergedIntoParticipantId),
                or(
                  eq(participants.userId, candidate.id),
                  eq(participants.email, email),
                  sql`lower(trim(${user.email})) = ${email}`,
                ),
              ),
            )
            .limit(1);
          if (duplicate) {
            await tx
              .insert(reviewTasks)
              .values({
                partnershipId: input.partnershipId,
                existingParticipationId: duplicate.id,
                candidateUserId: candidate.id,
                candidateEmail: email,
              })
              .onConflictDoNothing();
            return { duplicate: true as const };
          }
          const [created] = await tx
            .insert(participants)
            .values({
              projectId: scope.projectId,
              representedOrganizationId: scope.partnerId,
              userId: candidate.id,
              email,
              displayName: candidate.name,
            })
            .returning(selected);
          if (!created) {
            console.error("Participation insert returned no row");
            throw createSituationErrors(errors).internalFailure();
          }
          return { duplicate: false as const, created };
        });
        if (outcome.duplicate)
          throw createSituationErrors(errors).participationDuplicate();
        return outcome.created;
      } catch (error) {
        if (postgresCode(error) === "23505") {
          // A concurrent onboarding write can win the Participation unique key.
          // Recover its duplicate signal in a fresh transaction after rollback.
          const [candidate] = await db
            .select({ email: user.email })
            .from(user)
            .where(eq(user.id, input.userId))
            .limit(1);
          if (candidate) {
            const email = candidate.email.trim().toLowerCase();
            const [duplicate] = await db
              .select({ id: participants.id })
              .from(participants)
              .leftJoin(user, eq(user.id, participants.userId))
              .where(
                and(
                  eq(participants.projectId, scope.projectId),
                  isNull(participants.mergedIntoParticipantId),
                  or(
                    eq(participants.userId, input.userId),
                    eq(participants.email, email),
                    sql`lower(trim(${user.email})) = ${email}`,
                  ),
                ),
              )
              .limit(1);
            if (duplicate) {
              await db
                .insert(reviewTasks)
                .values({
                  partnershipId: input.partnershipId,
                  existingParticipationId: duplicate.id,
                  candidateUserId: input.userId,
                  candidateEmail: email,
                })
                .onConflictDoNothing();
              throw createSituationErrors(errors).participationDuplicate();
            }
          }
          console.error("Participation unique conflict has no scoped duplicate");
          throw createSituationErrors(errors).internalFailure();
        }
        if (postgresCode(error) === "23514")
          throw createSituationErrors(
            errors,
          ).participationRepresentationConflict();
        throw error;
      }
    });

  const update = authorized
    .input(rowInput.extend({ country: z.enum(EU_COUNTRY_CODES).nullable() }))
    .output(participation)
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "Correct a participation's country",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      // The Partner Organization alone corrects `country`, through the shared
      // policy the browser also evaluates; the server never trusts that decision.
      const scope = await requirePartnerScopeAuthority(
        context.headers,
        input.partnershipId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
        {
          hostingSide: () =>
            createSituationErrors(errors).partnerParticipationUpdateRequired(),
        },
      );
      return db.transaction(async (tx) => {
        // Shared lock order: the Partnership's Claim state guards this write.
        const { claim } = await lockClaimScope(
          tx,
          {
            projectId: scope.projectId,
            partnershipId: input.partnershipId,
            partnerOrganizationId: scope.partnerOrganizationId,
          },
          errors,
          "partnership",
        );
        if (claim && isPartnerEditLocked(claim.status))
          throw createSituationErrors(errors).participationUpdateLocked();
        const [changed] = await tx
          .update(participants)
          .set({ country: input.country })
          .where(
            and(
              eq(participants.id, input.id),
              eq(participants.projectId, scope.projectId),
              eq(
                participants.representedOrganizationId,
                scope.partnerOrganizationId,
              ),
              isNull(participants.mergedIntoParticipantId),
            ),
          )
          .returning(selected);
        if (!changed) throw createSituationErrors(errors).participationNotFound();
        return changed;
      });
    });

  const remove = authorized
    .input(rowInput)
    .output(z.object({ removed: z.literal(true) }))
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "Remove a participation",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const scope = await requirePartnerCoordination(
        input.partnershipId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
      );
      if (scope.partnerId !== context.session.activeOrganizationId)
        throw createSituationErrors(errors).partnerParticipationRemoveRequired();
      try {
        return await db.transaction(async (tx) => {
          // Shared lock order: the Partnership's Claim state guards this write.
          const { claim } = await lockClaimScope(
            tx,
            {
              projectId: scope.projectId,
              partnershipId: input.partnershipId,
              partnerOrganizationId: scope.partnerId,
            },
            errors,
            "partnership",
          );
          const [row] = await tx
            .select({ id: participants.id })
            .from(participants)
            .where(
              and(
                eq(participants.id, input.id),
                eq(participants.projectId, scope.projectId),
                eq(participants.representedOrganizationId, scope.partnerId),
                isNull(participants.mergedIntoParticipantId),
              ),
            )
            .for("update")
            .limit(1);
          if (!row) throw createSituationErrors(errors).participationNotFound();
          if (claim && isPartnerEditLocked(claim.status))
            throw createSituationErrors(errors).participationRemoveLocked();
          const [reference] = await tx
            .select({ id: participants.id })
            .from(participants)
            .where(
              and(
                eq(participants.id, input.id),
                or(
                  exists(
                    tx
                      .select({ id: journeys.id })
                      .from(journeys)
                      .where(eq(journeys.projectParticipantId, participants.id)),
                  ),
                  exists(
                    tx
                      .select({ id: allocations.projectParticipantId })
                      .from(allocations)
                      .where(
                        eq(allocations.projectParticipantId, participants.id),
                      ),
                  ),
                ),
              ),
            )
            .limit(1);
          if (reference)
            throw createSituationErrors(
              errors,
            ).participationJourneyOrCostReferenced();
          await tx.delete(participants).where(eq(participants.id, input.id));
          return { removed: true as const };
        });
      } catch (error) {
        if (postgresCode(error) === "23503")
          throw createSituationErrors(errors).participationReferenced();
        throw error;
      }
    });

  const hostedReportAccess = authorized
    .input(ProjectDetailInputSchema)
    .output(z.object({ allowed: z.boolean() }))
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "Check hosted participant report access",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const [project] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, input.projectId))
        .limit(1);
      if (!project) throw createSituationErrors(errors).projectNotFound();
      try {
        await requireHostCoordination(
          input.projectId,
          context.user.id,
          context.session.activeOrganizationId,
          errors,
        );
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "NOT_FOUND"
        )
          throw createSituationErrors(errors).hostCoordinationRequired();
        throw error;
      }
      return { allowed: true };
    });

  const listHosted = authorized
    .input(ProjectDetailInputSchema)
    .output(z.array(participation))
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "List participations of a hosted project",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      await requireHostCoordination(
        input.projectId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
      );
      return db
        .select(selected)
        .from(participants)
        .where(
          and(
            eq(participants.projectId, input.projectId),
            isNull(participants.mergedIntoParticipantId),
          ),
        );
    });

  /**
   * The read-only Hosting Participant view for one hosted Project. Hosting-side
   * coordination is the same authority the Projects list and Claims review
   * use, so an unrelated Organization and an unassigned coordinator are
   * refused here too.
   */
  const listHostedReport = authorized
    .input(ProjectDetailInputSchema)
    .output(hostedReport)
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "Get the hosting report of a project",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      await requireHostCoordination(
        input.projectId,
        context.user.id,
        context.session.activeOrganizationId,
        errors,
      );
      const agreement = currentAgreement();
      const [organizations, rows]: [
        Pick<typeof organization.$inferSelect, "id" | "name" | "country">[],
        HostedParticipantRow[],
      ] = await Promise.all([
        db
          .select({
            id: organization.id,
            name: organization.name,
            country: organization.country,
          })
          .from(partnerships)
          .innerJoin(
            organization,
            eq(organization.id, partnerships.organizationId),
          )
          .where(eq(partnerships.projectId, input.projectId)),
        db
          .select({
            participationId: participants.id,
            organizationId: participants.representedOrganizationId,
            organizationName: organization.name,
            organizationCountry: organization.country,
            displayName: participants.displayName,
            email: participants.email,
            accountEmail: user.email,
            country: participants.country,
            userId: participants.userId,
          })
          .from(participants)
          .innerJoin(
            organization,
            eq(organization.id, participants.representedOrganizationId),
          )
          .leftJoin(user, eq(user.id, participants.userId))
          .where(
            and(
              eq(participants.projectId, input.projectId),
              isNull(participants.mergedIntoParticipantId),
            ),
          ),
      ]);
      const userIds = [
        ...new Set(rows.flatMap((row) => (row.userId ? [row.userId] : []))),
      ];
      const published = isPublishedAgreement(agreement);
      const accepted =
        published && userIds.length
          ? await db
              .select({ userId: acceptances.userId })
              .from(acceptances)
              .where(
                and(
                  inArray(acceptances.userId, userIds),
                  eq(acceptances.version, agreement.id),
                  eq(acceptances.contentHash, agreement.contentHash),
                ),
              )
          : [];
      const acceptsCurrentVersion = new Set(accepted.map((row) => row.userId));
      return {
        projectId: input.projectId,
        agreement: { versionId: agreement.id, published },
        organizations: groupHostedParticipants(organizations, rows, (userId) =>
          acceptsCurrentVersion.has(userId),
        ),
      };
    });

  const listMine = authorized
    .input(ProjectDetailInputSchema)
    .output(z.array(participation))
    .meta(
      openapi({
        tags: ["Participations"],
        summary: "List the own participations in a project",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const agreement = currentAgreement();
      if (!isPublishedAgreement(agreement))
        throw createSituationErrors(errors).agreementUnavailable();
      const [profile] = await db
        .select({ id: profiles.userId })
        .from(profiles)
        .where(eq(profiles.userId, context.user.id))
        .limit(1);
      if (!profile) throw createSituationErrors(errors).incompleteProfile();
      const [acceptance] = await db
        .select({ id: acceptances.userId })
        .from(acceptances)
        .where(
          and(
            eq(acceptances.userId, context.user.id),
            eq(acceptances.version, agreement.id),
            eq(acceptances.contentHash, agreement.contentHash),
          ),
        )
        .limit(1);
      if (!acceptance) throw createSituationErrors(errors).agreementRequired();
      return db
        .select(selected)
        .from(participants)
        .innerJoin(projects, eq(projects.id, participants.projectId))
        .innerJoin(
          member,
          and(
            eq(member.organizationId, projects.organizationId),
            eq(member.userId, context.user.id),
          ),
        )
        .where(
          and(
            eq(participants.projectId, input.projectId),
            eq(participants.userId, context.user.id),
            isNull(participants.mergedIntoParticipantId),
            memberHasParticipantAccess(member.role),
          ),
        );
    });

  return {
    create,
    searchOnboarded,
    get,
    listPartnership,
    listForClaim,
    listHosted,
    listHostedReport,
    listMine,
    update,
    remove,
    pageAccess: { workspaceAccess, hostedReportAccess },
  };
}

const { pageAccess, ...publicParticipations } = createParticipationProcedures();
export const participationPageAccess = pageAccess;
export const participations = publicParticipations;
