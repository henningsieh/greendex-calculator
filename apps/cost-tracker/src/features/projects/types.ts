import type { UseQueryStatesReturn } from "nuqs";
import { z } from "zod";

import type { projectListParsers } from "@/features/projects/list-query-options";
import type {
  HostedProjectOptionSchema,
  ProjectCreateInputSchema,
  ProjectIdSchema,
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
export type ProjectId = z.infer<typeof ProjectIdSchema>;
export type ProjectCreateValues = z.input<typeof ProjectCreateInputSchema>;

export type HostedProjectOption = z.infer<typeof HostedProjectOptionSchema>;

export type ProjectPartnershipSummary = z.infer<
  typeof ProjectPartnershipSummarySchema
>;

export const PROJECT_STATUSES = ["open", "ready", "archived"] as const;
export const ProjectStatusSchema = z.enum(PROJECT_STATUSES);
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>;

export const PROJECT_LIST_SCOPES = ["hosted", "partner"] as const;
export type ProjectListScope = (typeof PROJECT_LIST_SCOPES)[number];

export const PROJECT_PAGE_SIZES = [25, 50, 100] as const;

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
