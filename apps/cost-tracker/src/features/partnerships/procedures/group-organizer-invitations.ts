import "server-only";
import { randomUUID } from "node:crypto";

import {
  addOrganizationRole,
  ORGANIZATION_ROLES,
} from "@greendex/auth/permissions";
import { projectCoordinationScope } from "@greendex/auth/project-coordination";
import { activateCoordinatorAssignment, db } from "@greendex/database";
import {
  groupOrganizerInvitationsTable as invitations,
  member,
  projectPartnerOrganizationsTable as partnerships,
  projectsTable as projects,
  user,
} from "@greendex/database/schema";
import { openapi } from "@orpc/openapi";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import {
  groupOrganizerInvitationTransition,
  groupOrganizerInvitationTransitions,
  invitationStatusAt,
} from "@/features/partnerships/group-organizer-invitation-lifecycle";
import {
  groupOrganizerInvitationSecret,
  isGroupOrganizerInvitationSecret,
} from "@/features/partnerships/procedures/group-organizer-invitation-link";
import {
  GroupOrganizerInvitationAcceptInputSchema,
  GroupOrganizerInvitationDeliverySchema,
  GroupOrganizerInvitationIdentitySchema,
  GroupOrganizerInvitationIssueInputSchema,
  GroupOrganizerInvitationResendInputSchema,
  PartnershipScopeInputSchema,
  GroupOrganizerInvitationSummarySchema,
} from "@/features/partnerships/validation-schemas";
import { sendGroupOrganizerInvitation } from "@/lib/email";
import type { LanguageCode } from "@/lib/i18n/types";
import { type SituationErrors, createSituationErrors } from "@/lib/orpc/errors";
import { authorized } from "@/lib/orpc/middleware";

const INVITATION_VALIDITY_MS = 7 * 24 * 60 * 60 * 1000;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type PartnershipScope = {
  partnershipId: string;
  projectId: string;
  organizationId: string;
};
type Invitation = typeof invitations.$inferSelect;
type Actor = {
  user: { id: string };
  session: { activeOrganizationId?: string | null };
};

function invitationSummary({
  id,
  email,
  status,
  issuedAt,
  expiresAt,
}: Invitation) {
  return {
    id,
    email,
    status: invitationStatusAt({ status, expiresAt }, new Date()),
    issuedAt,
    expiresAt,
  };
}

async function deliver(invitation: Invitation, locale: LanguageCode) {
  try {
    await sendGroupOrganizerInvitation({
      email: invitation.email,
      invitationId: invitation.id,
      secret: groupOrganizerInvitationSecret(invitation.id),
      locale,
    });
    return { ...invitationSummary(invitation), delivery: "sent" as const };
  } catch {
    // Transport errors may contain private addresses or message content.
    return { ...invitationSummary(invitation), delivery: "failed" as const };
  }
}

async function requirePartnership(
  executor: Pick<typeof db, "select">,
  partnershipId: string,
  actor: Actor,
  situation: SituationErrors,
): Promise<PartnershipScope> {
  const organizationId = actor.session.activeOrganizationId;
  if (!organizationId) throw situation.selectOrganization();
  const [scope] = await executor
    .select({
      partnershipId: partnerships.id,
      projectId: partnerships.projectId,
      organizationId: partnerships.organizationId,
    })
    .from(partnerships)
    .where(
      and(
        eq(partnerships.id, partnershipId),
        eq(partnerships.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!scope) throw situation.partnershipNotFound();
  return scope;
}

async function requirePartnerManager(
  executor: Pick<typeof db, "select">,
  scope: PartnershipScope,
  actor: Actor,
  situation: SituationErrors,
  lock: boolean,
) {
  const query = executor
    .select({ role: member.role })
    .from(member)
    .where(
      and(
        eq(member.userId, actor.user.id),
        eq(member.organizationId, scope.organizationId),
      ),
    )
    .limit(1);
  const [membership] = await (lock ? query.for("update") : query);
  if (!membership || projectCoordinationScope(membership.role) !== "organization")
    throw situation.organizationManagementRequired();
}

async function lockInvitationScope(
  tx: Transaction,
  scope: PartnershipScope,
  situation: SituationErrors,
) {
  // Project-first lock order shared by archive, direct assignment and all changes to invitations.
  const [project] = await tx
    .select({ archived: projects.costTrackerArchived })
    .from(projects)
    .where(eq(projects.id, scope.projectId))
    .for("update")
    .limit(1);
  if (!project || project.archived)
    throw situation.groupOrganizerInvitationClosed();
  const [partnership] = await tx
    .select({ id: partnerships.id })
    .from(partnerships)
    .where(
      and(
        eq(partnerships.id, scope.partnershipId),
        eq(partnerships.projectId, scope.projectId),
        eq(partnerships.organizationId, scope.organizationId),
      ),
    )
    .for("update")
    .limit(1);
  if (!partnership) throw situation.groupOrganizerInvitationNotFound();
}

async function findInvitation(
  executor: Pick<typeof db, "select">,
  id: string,
  situation: SituationErrors,
) {
  const [invitation] = await executor
    .select()
    .from(invitations)
    .where(eq(invitations.id, id))
    .limit(1);
  if (!invitation) throw situation.groupOrganizerInvitationNotFound();
  return invitation;
}

async function changeInvitation(
  tx: Transaction,
  invitationId: string,
  actor: Actor,
  situation: SituationErrors,
  event: "resend" | "cancel",
) {
  const initial = await findInvitation(tx, invitationId, situation);
  if (initial.organizationId !== actor.session.activeOrganizationId)
    throw situation.groupOrganizerInvitationNotFound();
  await lockInvitationScope(tx, initial, situation);
  await requirePartnerManager(tx, initial, actor, situation, true);
  const invitation = await findInvitation(tx, invitationId, situation);
  const now = new Date();
  const status = groupOrganizerInvitationTransition(
    invitationStatusAt(invitation, now),
    event,
  );
  if (!status) throw situation.groupOrganizerInvitationClosed();
  const [updated] = await tx
    .update(invitations)
    .set({
      status,
      ...(event === "resend"
        ? { expiresAt: new Date(+now + INVITATION_VALIDITY_MS) }
        : {}),
    })
    .where(eq(invitations.id, invitationId))
    .returning();
  if (!updated) throw situation.internalFailure();
  return updated;
}

async function grantOrganizerMembership(
  tx: Transaction,
  actorId: string,
  organizationId: string,
  now: Date,
  situation: SituationErrors,
) {
  const newRole = ORGANIZATION_ROLES.ProjectCoordinator;
  const [inserted] = await tx
    .insert(member)
    .values({
      id: randomUUID(),
      userId: actorId,
      organizationId,
      role: newRole,
      createdAt: now,
    })
    .onConflictDoNothing({ target: [member.organizationId, member.userId] })
    .returning({ id: member.id });
  if (inserted) return;
  const [current] = await tx
    .select({ id: member.id, role: member.role })
    .from(member)
    .where(
      and(eq(member.userId, actorId), eq(member.organizationId, organizationId)),
    )
    .for("update")
    .limit(1);
  if (!current) throw situation.notMember();
  if (projectCoordinationScope(current.role) !== "none") return;
  // Preserve the locked state rather than replacing the role snapshot from a session.
  const role = addOrganizationRole(current.role, newRole);
  await tx
    .update(member)
    .set({
      role,
      assignmentGeneration: sql`${member.assignmentGeneration} + 1`,
    })
    .where(eq(member.id, current.id));
}

export const groupOrganizerInvitations = {
  issue: authorized
    .input(GroupOrganizerInvitationIssueInputSchema)
    .output(GroupOrganizerInvitationDeliverySchema)
    .meta(
      openapi({
        tags: ["Partnerships"],
        summary: "Issue a Group Organizer Invitation",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const situation = createSituationErrors(errors);
      const invitation = await db.transaction(async (tx) => {
        const scope = await requirePartnership(
          tx,
          input.partnershipId,
          context,
          situation,
        );
        await lockInvitationScope(tx, scope, situation);
        await requirePartnerManager(tx, scope, context, situation, true);
        const now = new Date();
        const [pending] = await tx
          .select()
          .from(invitations)
          .where(
            and(
              eq(invitations.partnershipId, scope.partnershipId),
              eq(invitations.email, input.email),
              eq(invitations.status, "pending"),
            ),
          )
          .limit(1);
        if (pending) {
          const status = groupOrganizerInvitationTransition(
            pending.status,
            pending.organizationId !== scope.organizationId ||
              pending.projectId !== scope.projectId
              ? "cancel"
              : "expire",
          );
          if (
            status === "expired" &&
            invitationStatusAt(pending, now) === "pending"
          )
            throw situation.groupOrganizerInvitationAlreadyPending();
          if (status)
            await tx
              .update(invitations)
              .set({ status })
              .where(eq(invitations.id, pending.id));
        }
        const [created] = await tx
          .insert(invitations)
          .values({
            ...scope,
            email: input.email,
            issuedByUserId: context.user.id,
            issuedAt: now,
            expiresAt: new Date(+now + INVITATION_VALIDITY_MS),
          })
          .returning();
        if (!created) throw situation.internalFailure();
        return created;
      });
      return deliver(invitation, input.locale);
    }),
  list: authorized
    .input(PartnershipScopeInputSchema)
    .output(z.array(GroupOrganizerInvitationSummarySchema))
    .meta(
      openapi({
        tags: ["Partnerships"],
        summary: "List Group Organizer Invitations",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const situation = createSituationErrors(errors);
      const scope = await requirePartnership(
        db,
        input.partnershipId,
        context,
        situation,
      );
      await requirePartnerManager(db, scope, context, situation, false);
      const rows = await db
        .select()
        .from(invitations)
        .where(
          and(
            eq(invitations.partnershipId, scope.partnershipId),
            eq(invitations.organizationId, scope.organizationId),
            eq(invitations.projectId, scope.projectId),
          ),
        )
        .orderBy(desc(invitations.issuedAt), desc(invitations.id));
      return rows.map(invitationSummary);
    }),
  resend: authorized
    .input(GroupOrganizerInvitationResendInputSchema)
    .output(GroupOrganizerInvitationDeliverySchema)
    .meta(
      openapi({
        tags: ["Partnerships"],
        summary: "Resend a pending Group Organizer Invitation",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const invitation = await db.transaction((tx) =>
        changeInvitation(
          tx,
          input.invitationId,
          context,
          createSituationErrors(errors),
          "resend",
        ),
      );
      return deliver(invitation, input.locale);
    }),
  cancel: authorized
    .input(GroupOrganizerInvitationIdentitySchema)
    .output(GroupOrganizerInvitationSummarySchema)
    .meta(
      openapi({
        tags: ["Partnerships"],
        summary: "Cancel a pending Group Organizer Invitation",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const invitation = await db.transaction((tx) =>
        changeInvitation(
          tx,
          input.invitationId,
          context,
          createSituationErrors(errors),
          "cancel",
        ),
      );
      return invitationSummary(invitation);
    }),
  accept: authorized
    .input(GroupOrganizerInvitationAcceptInputSchema)
    .output(
      z.object({
        accepted: z.literal(true),
        organizationId: z.string(),
        partnershipId: z.string(),
      }),
    )
    .meta(
      openapi({
        method: "POST",
        tags: ["Partnerships"],
        summary: "Accept a Group Organizer Invitation",
      }),
    )
    .handler(async ({ input, context, errors }) => {
      const situation = createSituationErrors(errors);
      if (!isGroupOrganizerInvitationSecret(input.invitationId, input.secret))
        throw situation.groupOrganizerInvitationNotFound();
      return db.transaction(async (tx) => {
        const initial = await findInvitation(tx, input.invitationId, situation);
        await lockInvitationScope(tx, initial, situation);
        const invitation = await findInvitation(
          tx,
          input.invitationId,
          situation,
        );
        const [account] = await tx
          .select({ email: user.email, verified: user.emailVerified })
          .from(user)
          .where(eq(user.id, context.user.id))
          // Hold verification stable without blocking assignment foreign-key checks.
          .for("no key update")
          .limit(1);
        if (!account || account.email.trim().toLowerCase() !== invitation.email)
          throw situation.groupOrganizerInvitationWrongAccount();
        if (!account.verified) throw situation.verifyEmail();
        const { organizationId, partnershipId } = invitation;
        const result = { accepted: true as const, organizationId, partnershipId };
        if (
          invitation.status === "accepted" &&
          invitation.acceptedByUserId === context.user.id
        )
          return result;
        const now = new Date();
        const status = groupOrganizerInvitationTransition(
          invitationStatusAt(invitation, now),
          "accept",
        );
        if (!status) throw situation.groupOrganizerInvitationClosed();
        await grantOrganizerMembership(
          tx,
          context.user.id,
          organizationId,
          now,
          situation,
        );
        await activateCoordinatorAssignment(tx, {
          partnershipId,
          userId: context.user.id,
        });
        await tx
          .update(invitations)
          .set({ status, acceptedByUserId: context.user.id })
          .where(eq(invitations.id, invitation.id));
        return result;
      });
    }),
};

export async function closeGroupOrganizerInvitationsForArchive(
  tx: Transaction,
  projectId: string,
) {
  const pending = "pending";
  const status = groupOrganizerInvitationTransitions[pending].archive;
  await tx
    .update(invitations)
    .set({ status })
    .where(
      and(eq(invitations.projectId, projectId), eq(invitations.status, pending)),
    );
}
