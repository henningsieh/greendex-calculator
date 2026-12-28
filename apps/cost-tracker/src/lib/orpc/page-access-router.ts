import "server-only";
import { claimQueuePageAccess } from "@/features/claims/procedures/queue";
import { organizationPageAccess } from "@/features/organizations/procedures/staff-invites";
import { participationPageAccess } from "@/features/participations/procedures/core";
import {
  partnershipListPageAccess,
  partnershipPageAccess,
} from "@/features/partnerships/procedures/core";
import { projectPageAccess } from "@/features/projects/procedures/core";
import {
  hostedProjectExists,
  spaProjectAccess,
  spaStaffScope,
} from "@/features/projects/procedures/spa-access";
import { router } from "@/lib/orpc/router";

export const pageAccessRouter = {
  authentication: router.authentication,
  participations: participationPageAccess,
  organizationPageAccess,
  claimQueuePageAccess,
  partnershipListPageAccess,
  projectPageAccess,
  spaProjectAccess,
  spaStaffScope,
  hostedProjectExists,
  partnershipPageAccess,
};
