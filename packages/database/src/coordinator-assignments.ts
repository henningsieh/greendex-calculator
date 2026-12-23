import { ne, sql } from "drizzle-orm";

import type { db } from "./client";
import {
  hostProjectAssignmentsTable as hosted,
  partnerCoordinatorAssignmentsTable as partner,
} from "./schema";

export function activateCoordinatorAssignment(
  executor: Pick<typeof db, "insert">,
  assignment:
    | Pick<typeof hosted.$inferInsert, "projectId" | "userId">
    | Pick<typeof partner.$inferInsert, "partnershipId" | "userId">,
) {
  // The binding trigger stamps the Membership's current generation on INSERT.
  const assignmentGeneration = sql`excluded.assignment_generation`;
  if ("projectId" in assignment) {
    return executor
      .insert(hosted)
      .values(assignment)
      .onConflictDoUpdate({
        target: [hosted.projectId, hosted.userId],
        set: { assignmentGeneration },
        setWhere: ne(hosted.assignmentGeneration, assignmentGeneration),
      });
  }
  return executor
    .insert(partner)
    .values(assignment)
    .onConflictDoUpdate({
      target: [partner.partnershipId, partner.userId],
      set: { assignmentGeneration },
      setWhere: ne(partner.assignmentGeneration, assignmentGeneration),
    });
}
