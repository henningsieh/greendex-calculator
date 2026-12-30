import { createHash } from "node:crypto";

import { projectCoordinationScope } from "@greendex/auth/project-coordination";
import { activateCoordinatorAssignment, db } from "@greendex/database";
import { member, projectsTable } from "@greendex/database/schema";
import { openapi } from "@orpc/openapi";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { requireCostTrackerRole } from "@/features/organizations/roles";
import { CreateProjectRequestSchema } from "@/features/projects/validation-schemas";
import { createSituationErrors } from "@/lib/orpc/errors";
import { authorized } from "@/lib/orpc/middleware";

export const create = authorized
  .input(CreateProjectRequestSchema)
  .output(z.object({ id: z.string() }))
  .meta(
    openapi({
      tags: ["Projects"],
      summary: "Create a project",
    }),
  )
  .handler(async ({ context, errors, input }) => {
    const organizationId = context.session.activeOrganizationId;
    if (!organizationId) {
      throw createSituationErrors(errors).selectOrganization();
    }
    const { expectedOrganizationId, operationId, ...details } = input;
    if (
      expectedOrganizationId !== undefined &&
      expectedOrganizationId !== organizationId
    ) {
      throw createSituationErrors(errors).organizationChanged();
    }

    return db.transaction(async (tx) => {
      const [membership] = await tx
        .select({ id: member.id, role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, organizationId),
            eq(member.userId, context.user.id),
          ),
        )
        .for("update")
        .limit(1);
      if (!membership) {
        throw createSituationErrors(errors).notMember();
      }

      requireCostTrackerRole(membership.role, () =>
        createSituationErrors(errors).invalidOrganizationRole(),
      );
      if (projectCoordinationScope(membership.role) !== "organization") {
        throw createSituationErrors(errors).organizationManagementRequired();
      }
      let project: { id: string } | undefined;
      if (operationId === undefined) {
        [project] = await tx
          .insert(projectsTable)
          .values({ ...details, organizationId })
          .returning({ id: projectsTable.id });
      } else {
        const creationOperationFingerprint = createHash("sha256")
          .update(
            JSON.stringify([
              "v1",
              details.name,
              details.startDate.toISOString(),
              details.endDate.toISOString(),
              details.location,
              details.country,
              details.welcomeMessage ?? null,
            ]),
          )
          .digest("hex");
        [project] = await tx
          .insert(projectsTable)
          .values({
            ...details,
            organizationId,
            creationOperationId: operationId,
            creationOperationFingerprint,
          })
          .onConflictDoNothing({
            target: [
              projectsTable.organizationId,
              projectsTable.creationOperationId,
            ],
          })
          .returning({ id: projectsTable.id });

        if (!project) {
          const [receipt] = await tx
            .select({
              id: projectsTable.id,
              fingerprint: projectsTable.creationOperationFingerprint,
            })
            .from(projectsTable)
            .where(
              and(
                eq(projectsTable.organizationId, organizationId),
                eq(projectsTable.creationOperationId, operationId),
              ),
            )
            .limit(1);
          if (!receipt) throw createSituationErrors(errors).internalFailure();
          if (receipt.fingerprint !== creationOperationFingerprint)
            throw createSituationErrors(errors).projectCreationConflict();
          return { id: receipt.id };
        }
      }
      if (!project) throw createSituationErrors(errors).internalFailure();

      await activateCoordinatorAssignment(tx, {
        projectId: project.id,
        userId: context.user.id,
      });
      return project;
    });
  });
