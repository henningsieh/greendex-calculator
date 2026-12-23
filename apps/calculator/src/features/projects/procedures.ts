import type { ProjectLifecyclePermission } from "@greendex/auth/permissions";
import {
  currentCoordinationAssignmentFilter,
  hostedProjectAccessFilter,
} from "@greendex/auth/project-coordination";
import { bindProjectLifecycleAuthorization } from "@greendex/auth/project-lifecycle-authorization";
import { activateCoordinatorAssignment, db } from "@greendex/database";
import {
  hostProjectAssignmentsTable,
  participantJourneysTable,
  projectSharedTravelLegsTable,
  projectParticipantsTable,
  projectsTable,
  session as sessionTable,
  user,
} from "@greendex/database/schema";
import { openapi } from "@orpc/openapi";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { ProjectParticipantWithUserSchema } from "@/features/participants/validation-schemas";
import { DEFAULT_PROJECT_SORT } from "@/features/projects/types";
import { computeSortDesc, orderByClauseFor } from "@/features/projects/utils";
import { base } from "@/lib/orpc/context";
import { authorized, requireProjectPermissions } from "@/lib/orpc/middleware";

import {
  ProjectCreateFormSchema,
  ListProjectsInputSchema,
  ProjectIdInputSchema,
  UpdateProjectInputSchema,
  ArchiveProjectInputSchema,
  ReopenProjectInputSchema,
  SetActiveProjectInputSchema,
  ProjectParticipantsInputSchema,
  BatchDeleteProjectsInputSchema,
  ProjectForParticipationSchema,
  ProjectWithRelationsSchema,
  ProjectWithLifecycleSchema,
} from "./validation-schemas";

const authorizeCalculatorProjectLifecycle = bindProjectLifecycleAuthorization(
  "calculatorProjectLifecycle",
);

const currentHostAssignments = {
  where: (
    assignment: Pick<
      typeof hostProjectAssignmentsTable,
      "membershipId" | "assignmentGeneration"
    >,
  ) => currentCoordinationAssignmentFilter(db, assignment),
  with: { user: true },
} as const;

async function lifecycleAvailability(
  projectId: string,
  actorId: string,
  activeOrganizationId: string,
) {
  const decisions = await authorizeCalculatorProjectLifecycle.batch({
    executor: db,
    projectIds: [projectId],
    actorId,
    activeOrganizationId,
    actions: ["archive", "reopen"],
  });
  return {
    canArchive: decisions.get(projectId)?.get("archive")?.allowed === true,
    canReopen: decisions.get(projectId)?.get("reopen")?.allowed === true,
  };
}

type ProjectActor = {
  user: { id: string };
  session: { activeOrganizationId?: string | null };
};

export async function calculatorHostedProjects(
  context: ProjectActor,
  action: "read" | "coordinate",
) {
  const organizationId = context.session.activeOrganizationId;
  return organizationId
    ? hostedProjectAccessFilter(db, context.user.id, organizationId, action)
    : null;
}

/**
 * Create a new project
 *
 * Requires:
 * - Authentication
 * - Active organization
 * - "create" permission on project resource (owner/admin)
 */
export const createProject = authorized
  .use(requireProjectPermissions(["create"]))
  .meta(
    openapi({
      method: "POST",
      path: "/projects",
      summary: "Create a new project",
      tags: ["project"],
    }),
  )
  .input(ProjectCreateFormSchema)
  .output(
    z.object({
      success: z.boolean(),
      project: ProjectWithRelationsSchema,
    }),
  )
  .handler(async ({ input, context, errors }) => {
    if (!context.session.activeOrganizationId) {
      throw errors.BAD_REQUEST({
        message: "No active organization. Please select an organization first.",
      });
    }

    const newProject = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(projectsTable)
        .values({
          ...input,
          organizationId: context.session.activeOrganizationId!,
        })
        .returning();
      await activateCoordinatorAssignment(tx, {
        projectId: created.id,
        userId: context.user.id,
      });
      return created;
    });

    // Fetch the created project with its Host assignment
    const project = await db.query.projectsTable.findFirst({
      where: eq(projectsTable.id, newProject.id),
      with: {
        hostAssignments: currentHostAssignments,
        organization: true,
      },
    });

    if (!project) {
      throw errors.BAD_REQUEST({
        message: "Failed to fetch created project",
      });
    }

    return {
      success: true,
      project,
    };
  });

export const listProjects = authorized
  .meta(
    openapi({
      method: "GET",
      path: "/projects",
      summary: "List all projects in the active organization",
      tags: ["project"],
    }),
  )
  .input(ListProjectsInputSchema)
  .output(z.array(ProjectWithLifecycleSchema))
  .handler(async ({ input, context, errors }) => {
    if (!context.session.activeOrganizationId) {
      throw errors.BAD_REQUEST({
        message: "No active organization. Please select an organization first.",
      });
    }

    // Determine sort order using DEFAULT_PROJECT_SORT as source of truth
    const sortField = input?.sort_by ?? DEFAULT_PROJECT_SORT.column;
    const sortDesc = computeSortDesc(input);
    const orderByClause = orderByClauseFor(sortField, sortDesc);

    const filter = await calculatorHostedProjects(context, "read");
    if (!filter)
      throw errors.FORBIDDEN({ message: "Missing required permissions: read" });
    const scoped = db
      .select({ id: projectsTable.id })
      .from(projectsTable)
      .where(filter);
    const conditions = [
      inArray(projectsTable.id, scoped),
      ...(input?.archived !== undefined
        ? [eq(projectsTable.archived, input.archived)]
        : []),
    ];

    const projects = await db.query.projectsTable.findMany({
      where: and(...conditions),
      orderBy: [orderByClause],
      with: {
        hostAssignments: currentHostAssignments,
        organization: true,
      },
    });

    const decisions = await authorizeCalculatorProjectLifecycle.batch({
      executor: db,
      projectIds: projects.map((project) => project.id),
      actorId: context.user.id,
      activeOrganizationId: context.session.activeOrganizationId,
      actions: ["archive", "reopen"],
    });
    return projects.map((project) => ({
      ...project,
      canArchive: decisions.get(project.id)?.get("archive")?.allowed === true,
      canReopen: decisions.get(project.id)?.get("reopen")?.allowed === true,
    }));
  });

/**
 * Get project details by ID
 *
 * Requires:
 * - Authentication
 * - "read" permission on project resource
 * - Project must belong to user's active organization
 */
export const getProjectById = authorized
  .meta(
    openapi({
      method: "GET",
      path: "/projects/{id}",
      summary: "Get project details by ID",
      tags: ["project"],
    }),
  )
  .input(ProjectIdInputSchema)
  .output(ProjectWithLifecycleSchema)
  .handler(async ({ input, context, errors }) => {
    if (!context.session.activeOrganizationId) {
      throw errors.BAD_REQUEST({
        message: "No active organization. Please select an organization first.",
      });
    }

    // First, check if project exists at all
    const projectExists = await db.query.projectsTable.findFirst({
      where: eq(projectsTable.id, input.id),
    });

    if (!projectExists) {
      throw errors.NOT_FOUND({
        message: "Project not found",
      });
    }

    const filter = await calculatorHostedProjects(context, "read");
    const [accessible] = filter
      ? await db
          .select({ id: projectsTable.id })
          .from(projectsTable)
          .where(and(eq(projectsTable.id, input.id), filter))
          .limit(1)
      : [];
    if (!accessible)
      throw errors.FORBIDDEN({
        message: "You don't have access to this project",
      });

    // Fetch project and verify it belongs to user's organization
    const existingProject = await db.query.projectsTable.findFirst({
      where: and(
        eq(projectsTable.id, input.id),
        eq(projectsTable.organizationId, context.session.activeOrganizationId),
      ),
      with: {
        hostAssignments: currentHostAssignments,
        organization: true,
      },
    });

    if (!existingProject) {
      throw errors.FORBIDDEN({
        message: "You don't have access to this project",
      });
    }

    return {
      ...existingProject,
      ...(await lifecycleAvailability(
        existingProject.id,
        context.user.id,
        context.session.activeOrganizationId,
      )),
    };
  });

/**
 * Update project details
 *
 * Requires:
 * - Authentication
 * - "update" permission on project resource (owner/admin)
 * - Project must belong to user's active organization
 */
export const updateProject = authorized
  .meta(
    openapi({
      method: "PATCH",
      path: "/projects/{id}",
      summary: "Update project details",
      tags: ["project"],
    }),
  )
  .input(UpdateProjectInputSchema)
  .output(
    z.object({
      success: z.boolean(),
      project: ProjectWithRelationsSchema,
    }),
  )
  .handler(async ({ input, context, errors }) => {
    if (!context.session.activeOrganizationId) {
      throw errors.BAD_REQUEST({
        message: "No active organization. Please select an organization first.",
      });
    }

    // Verify project belongs to user's organization before updating
    const [existingProject] = await db
      .select()
      .from(projectsTable)
      .where(
        and(
          eq(projectsTable.id, input.id),
          eq(projectsTable.organizationId, context.session.activeOrganizationId),
        ),
      )
      .limit(1);

    if (!existingProject) {
      throw errors.NOT_FOUND({
        message: "Project not found",
      });
    }

    const filter = await calculatorHostedProjects(context, "coordinate");
    const [authorizedProject] = filter
      ? await db
          .select({ id: projectsTable.id })
          .from(projectsTable)
          .where(and(eq(projectsTable.id, input.id), filter))
          .limit(1)
      : [];
    if (!authorizedProject)
      throw errors.FORBIDDEN({
        message: "You don't have permission to update this project",
      });

    const { organizationId: _organizationId, ...writableData } = input.data;
    await db
      .update(projectsTable)
      .set(writableData)
      .where(eq(projectsTable.id, input.id));

    // Fetch the updated project with responsible user
    const project = await db.query.projectsTable.findFirst({
      where: eq(projectsTable.id, input.id),
      with: {
        hostAssignments: currentHostAssignments,
        organization: true,
      },
    });

    if (!project) {
      throw errors.BAD_REQUEST({
        message: "Failed to fetch updated project",
      });
    }

    return {
      success: true,
      project,
    };
  });

/**
 * Delete a project
 *
 * Requires:
 * - Authentication
 * - Organization Owner role
 * - Project must belong to user's active organization
 */
export const deleteProject = authorized
  .use(requireProjectPermissions(["delete"]))
  .meta(
    openapi({
      method: "DELETE",
      path: "/projects/{id}",
      summary: "Delete a project",
      tags: ["project"],
    }),
  )
  .input(ProjectIdInputSchema)
  .output(
    z.object({
      success: z.boolean(),
    }),
  )
  .handler(async ({ input, context, errors }) => {
    if (!context.session.activeOrganizationId) {
      throw errors.BAD_REQUEST({
        message: "No active organization. Please select an organization first.",
      });
    }

    // Verify project exists and belongs to organization
    const [existingProject] = await db
      .select()
      .from(projectsTable)
      .where(
        and(
          eq(projectsTable.id, input.id),
          eq(projectsTable.organizationId, context.session.activeOrganizationId),
        ),
      )
      .limit(1);

    if (!existingProject) {
      throw errors.NOT_FOUND({
        message: "Project not found or you don't have access to it",
      });
    }

    // Delete the project
    await db.delete(projectsTable).where(eq(projectsTable.id, input.id));

    return {
      success: true,
    };
  });

/**
 * Archive a project
 *
 * Requires:
 * - Authentication
 * - Organization Owner role, or admin role with a Host assignment
 * - Project must belong to user's active organization
 */
function lifecycleCommand(action: ProjectLifecyclePermission) {
  return authorized
    .meta(
      openapi({
        method: "PATCH",
        path: `/projects/{id}/${action}`,
        summary: action === "archive" ? "Archive a project" : "Reopen a project",
        tags: ["project"],
      }),
    )
    .input(
      action === "archive" ? ArchiveProjectInputSchema : ReopenProjectInputSchema,
    )
    .output(
      z.object({
        success: z.boolean(),
        project: ProjectWithRelationsSchema,
      }),
    )
    .handler(async ({ input, context, errors }) => {
      if (!context.session.activeOrganizationId) {
        throw errors.FORBIDDEN({
          message: "No active organization. Please select an organization first.",
        });
      }

      const decision = await authorizeCalculatorProjectLifecycle({
        executor: db,
        projectId: input.id,
        actorId: context.user.id,
        activeOrganizationId: context.session.activeOrganizationId,
        action,
      });
      if (!decision.allowed) {
        if (decision.reason === "projectNotFound") {
          throw errors.NOT_FOUND({
            message: "Project not found or you don't have access to it",
          });
        }
        throw errors.FORBIDDEN({
          message:
            "You don't have permission to change this project's archive state.",
        });
      }

      await db
        .update(projectsTable)
        .set({ archived: action === "archive" })
        .where(
          and(
            eq(projectsTable.id, input.id),
            eq(
              projectsTable.organizationId,
              context.session.activeOrganizationId,
            ),
          ),
        );

      const project = await db.query.projectsTable.findFirst({
        where: and(
          eq(projectsTable.id, input.id),
          eq(projectsTable.organizationId, context.session.activeOrganizationId),
        ),
        with: {
          hostAssignments: currentHostAssignments,
          organization: true,
        },
      });

      if (!project) {
        throw errors.BAD_REQUEST({
          message: "Failed to fetch archived project",
        });
      }

      return {
        success: true,
        project,
      };
    });
}

export const archiveProject = lifecycleCommand("archive");
export const reopenProject = lifecycleCommand("reopen");

/**
 * Set active project for the session
 *
 * Requires:
 * - Authentication
 * - "read" permission on project resource
 * - Organization Owner, admin, or coordinator role
 * - Project must belong to user's active organization (if projectId is provided)
 */
export const setActiveProject = authorized
  .meta(
    openapi({
      method: "POST",
      path: "/projects/active",
      summary: "Set active project",
      tags: ["project"],
    }),
  )
  .input(SetActiveProjectInputSchema)
  .handler(async ({ input, context, errors }) => {
    // If projectId is provided, verify user has access to it
    if (input.projectId) {
      if (!context.session.activeOrganizationId) {
        throw errors.BAD_REQUEST({
          message: "No active organization. Please select an organization first.",
        });
      }

      const [existingProject] = await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(
          and(
            eq(projectsTable.id, input.projectId),
            eq(
              projectsTable.organizationId,
              context.session.activeOrganizationId,
            ),
          ),
        )
        .limit(1);
      if (!existingProject)
        throw errors.NOT_FOUND({ message: "This Project was not found" });
      const filter = await calculatorHostedProjects(context, "coordinate");
      const [accessible] = filter
        ? await db
            .select({ id: projectsTable.id })
            .from(projectsTable)
            .where(and(eq(projectsTable.id, input.projectId), filter))
            .limit(1)
        : [];
      if (!accessible)
        throw errors.FORBIDDEN({
          message: "You don't have permission to set an active project",
        });
    }

    await db
      .update(sessionTable)
      .set({
        activeProjectId: input.projectId,
      })
      .where(eq(sessionTable.id, context.session.id));

    return {
      success: true,
    };
  });

/**
 * Get project participants with details
 *
 * Requires:
 * - Authentication
 * - "read" permission on project resource
 * - Project must belong to user's active organization
 */
export const getProjectParticipants = authorized
  .meta(
    openapi({
      method: "GET",
      path: "/projects/{projectId}/participants",
      summary: "Get project participants with user details",
      tags: ["project"],
    }),
  )
  .input(ProjectParticipantsInputSchema)
  .output(z.array(ProjectParticipantWithUserSchema))
  .handler(async ({ input, context, errors }) => {
    if (!context.session.activeOrganizationId) {
      throw errors.BAD_REQUEST({
        message: "No active organization. Please select an organization first.",
      });
    }

    const filter = await calculatorHostedProjects(context, "read");
    const [project] = filter
      ? await db
          .select({ id: projectsTable.id })
          .from(projectsTable)
          .where(and(eq(projectsTable.id, input.projectId), filter))
          .limit(1)
      : [];
    if (!project)
      throw errors.FORBIDDEN({
        message: "You don't have access to this project",
      });
    const staffFilter = await calculatorHostedProjects(context, "coordinate");
    const [staff] = staffFilter
      ? await db
          .select({ id: projectsTable.id })
          .from(projectsTable)
          .where(and(eq(projectsTable.id, input.projectId), staffFilter))
          .limit(1)
      : [];

    // Participation owns display identity; a linked User is optional.
    const participants = await db
      .select({
        id: projectParticipantsTable.id,
        projectId: projectParticipantsTable.projectId,
        representedOrganizationId:
          projectParticipantsTable.representedOrganizationId,
        displayName: projectParticipantsTable.displayName,
        email: projectParticipantsTable.email,
        userId: projectParticipantsTable.userId,
        country: projectParticipantsTable.country,
        mergedIntoParticipantId: projectParticipantsTable.mergedIntoParticipantId,
        mergedAt: projectParticipantsTable.mergedAt,
        mergedByUserId: projectParticipantsTable.mergedByUserId,
        createdAt: projectParticipantsTable.createdAt,
        updatedAt: projectParticipantsTable.updatedAt,
        journey: participantJourneysTable,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      })
      .from(projectParticipantsTable)
      .leftJoin(user, eq(projectParticipantsTable.userId, user.id))
      .leftJoin(
        participantJourneysTable,
        eq(
          participantJourneysTable.projectParticipantId,
          projectParticipantsTable.id,
        ),
      )
      .where(
        and(
          eq(projectParticipantsTable.projectId, input.projectId),
          staff
            ? undefined
            : eq(projectParticipantsTable.userId, context.user.id),
        ),
      );

    // NOTE: Demo delay has been moved into a global orpc middleware

    return participants;
  });

/**
 * Batch delete projects
 *
 * Requires:
 * - Authentication
 * - Organization Owner role
 * - All projects must belong to user's active organization
 */
export const batchDeleteProjects = authorized
  .use(requireProjectPermissions(["delete"]))
  .meta(
    openapi({
      method: "DELETE",
      path: "/projects/batch",
      summary: "Batch delete multiple projects",
      tags: ["project"],
    }),
  )
  .input(BatchDeleteProjectsInputSchema)
  .output(
    z.object({
      success: z.boolean(),
      deletedCount: z.number(),
    }),
  )
  .handler(async ({ input, context, errors }) => {
    if (!context.session.activeOrganizationId) {
      throw errors.BAD_REQUEST({
        message: "No active organization. Please select an organization first.",
      });
    }

    // Verify all projects belong to user's organization and check permissions
    const projectsToDelete = await db
      .select({ id: projectsTable.id })
      .from(projectsTable)
      .where(
        and(
          inArray(projectsTable.id, input.projectIds),
          eq(projectsTable.organizationId, context.session.activeOrganizationId),
        ),
      );

    if (projectsToDelete.length !== input.projectIds.length) {
      throw errors.FORBIDDEN({
        message:
          "Some projects don't exist or you don't have permission to delete them",
      });
    }

    // Delete the projects
    const result = await db
      .delete(projectsTable)
      .where(
        and(
          inArray(projectsTable.id, input.projectIds),
          eq(projectsTable.organizationId, context.session.activeOrganizationId),
        ),
      );

    return {
      success: true,
      deletedCount: result.rowCount || 0,
    };
  });

// ============================================================================
// PUBLIC PROCEDURES (NO AUTH REQUIRED)
// ============================================================================

/**
 * Get project for public participation (no auth required)
 *
 * This is a public endpoint used by the participation form.
 * Returns project details with seeded Project Shared Travel Legs.
 */
export const getProjectForParticipation = base
  .meta(
    openapi({
      method: "GET",
      path: "/projects/{id}/participate",
      summary: "Get project details for participation (public)",
      tags: ["project", "public"],
    }),
  )
  .input(ProjectIdInputSchema)
  .output(ProjectForParticipationSchema)
  .handler(async ({ input, errors }) => {
    // Fetch project (no organization check needed for public participation)
    const project = await db.query.projectsTable.findFirst({
      where: eq(projectsTable.id, input.id),
      with: {
        hostAssignments: currentHostAssignments,
        organization: true,
        sharedTravelLegs: {
          orderBy: [asc(projectSharedTravelLegsTable.createdAt)],
          with: {
            project: true,
          },
        },
      },
    });

    if (!project) {
      throw errors.NOT_FOUND({
        message: "Project not found",
      });
    }

    const { hostAssignments, ...publicProject } = project;
    return {
      ...publicProject,
      hostCoordinatorNames: hostAssignments
        .map(({ user }) => user.name)
        .sort((left, right) => left.localeCompare(right)),
    };
  });
