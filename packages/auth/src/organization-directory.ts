import { db } from "@greendex/database";
import { member, organization } from "@greendex/database/schema";
import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { and, eq } from "drizzle-orm";

import { hasOrganizationRole, ORGANIZATION_ROLES } from "./organization-roles";

export async function canReadOrganizationDirectory(
  userId: string,
  organizationId: string,
): Promise<boolean> {
  const membership = await db.query.member.findFirst({
    where: and(
      eq(member.userId, userId),
      eq(member.organizationId, organizationId),
    ),
    columns: { role: true },
  });
  return (
    !!membership &&
    (hasOrganizationRole(membership.role, ORGANIZATION_ROLES.OrganizationOwner) ||
      hasOrganizationRole(membership.role, ORGANIZATION_ROLES.OrganizationAdmin))
  );
}

// Better Auth's organization directory endpoints otherwise require only Membership.
export const organizationDirectory: BetterAuthPlugin = {
  id: "organization-directory",
  hooks: {
    before: [
      {
        matcher: ({ path }) =>
          path === "/organization/list-members" ||
          path === "/organization/get-active-member-role",
        handler: createAuthMiddleware(async (ctx) => {
          const session = await getSessionFromCtx(ctx);
          if (!session) throw new APIError("UNAUTHORIZED");
          if (
            ctx.path === "/organization/get-active-member-role" &&
            (!ctx.query?.userId || ctx.query.userId === session.user.id)
          )
            return;

          let organizationId =
            ctx.query?.organizationId || session.session.activeOrganizationId;
          if (ctx.query?.organizationSlug) {
            const target = await db.query.organization.findFirst({
              where: eq(organization.slug, ctx.query.organizationSlug),
              columns: { id: true },
            });
            organizationId = target?.id;
          }
          if (
            !organizationId ||
            !(await canReadOrganizationDirectory(session.user.id, organizationId))
          ) {
            throw new APIError("FORBIDDEN");
          }
        }),
      },
    ],
    after: [
      {
        matcher: ({ path }) => path === "/organization/get-full-organization",
        handler: createAuthMiddleware(async (ctx) => {
          // The native endpoint has resolved the target and checked Membership.
          const details = ctx.context.returned;
          if (
            !details ||
            typeof details !== "object" ||
            !("id" in details) ||
            typeof details.id !== "string" ||
            !("members" in details) ||
            !Array.isArray(details.members)
          )
            return;
          const session = await getSessionFromCtx(ctx);
          if (
            session &&
            (await canReadOrganizationDirectory(session.user.id, details.id))
          )
            return;

          return ctx.json({
            ...details,
            members: details.members.filter(
              (entry: { userId: string }) => entry.userId === session?.user.id,
            ),
          });
        }),
      },
    ],
  },
};
