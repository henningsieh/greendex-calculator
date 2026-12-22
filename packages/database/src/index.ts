/**
 * @greendex/database
 * Drizzle ORM setup and database client
 */

// Export database client
export { db, createDbConnection } from "./client";
export { activateCoordinatorAssignment } from "./coordinator-assignments";

// Export all schemas
export * from "./schema";

// Export types
export type { NodePgDatabase } from "drizzle-orm/node-postgres";
