import type { UseQueryStatesReturn } from "nuqs";
import type { z } from "zod";

import type { projectListParsers } from "@/features/projects/list-query-options";
import type {
  HostedProjectOptionSchema,
  ProjectPartnershipSummarySchema,
} from "@/features/projects/validation-schemas";
import type {
  HostedProjectListInputSchema,
  HostedProjectListSchema,
  PartnerProjectListInputSchema,
  PartnerProjectListSchema,
} from "@/features/projects/validation-schemas";

export type ProjectListQueryState = UseQueryStatesReturn<
  typeof projectListParsers
>;

export type HostedProjectListInput = z.output<
  typeof HostedProjectListInputSchema
>;
export type PartnerProjectListInput = z.output<
  typeof PartnerProjectListInputSchema
>;
export type ProjectListInput = PartnerProjectListInput;
export type HostedProjectList = z.output<typeof HostedProjectListSchema>;
export type PartnerProjectList = z.output<typeof PartnerProjectListSchema>;
export type ProjectListData = HostedProjectList | PartnerProjectList;
export type ProjectListRow = ProjectListData["rows"][number];
export type ParticipantTarget =
  | { projectId: string; partnershipId?: never }
  | { partnershipId: string; projectId?: never };

export type HostedProjectOption = z.infer<typeof HostedProjectOptionSchema>;

export type ProjectPartnershipSummary = z.infer<
  typeof ProjectPartnershipSummarySchema
>;

export type { ProjectStatus } from "@/features/projects/validation-schemas";

export type { ProjectListCursor } from "@/features/projects/list-cursor.server";

export type {
  ProjectAction,
  projectStatus,
  ProjectState,
} from "@/features/projects/project-lifecycle";

export type {
  ProjectListState,
  ProjectListScopeAvailability,
} from "@/features/projects/list-query-options";
