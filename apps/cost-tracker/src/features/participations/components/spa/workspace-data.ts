"use client";
import {
  useQuery,
  useQueryClient,
  useMutation,
  type QueryClient,
} from "@tanstack/react-query";

import { ProjectStatusSchema } from "@/features/projects/types";
import {
  useNotifications,
  type NotificationResult,
} from "@/features/shell/components/notifications";
import { useHydrated } from "@/hooks/use-hydrated";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";
import { useApiErrorText } from "@/lib/orpc/use-api-error-text";

export type Project = Outputs["projects"]["get"];
export type Hosted = Extract<Project, { relationship: "hosted" }>;
export type Partner = Extract<Project, { relationship: "partner" }>;
export type Roster = Outputs["participations"]["listPartnership"];
export const workspacePolicy = {
  meta: { costTrackerORPC: true },
  retry: false,
  staleTime: 15000,
} as const;

// Parallel slots hydrate independently. A fast response in the first must not
// replace the other slot's server-rendered skeleton during hydration.
export function useProject(projectId: string) {
  const hydrated = useHydrated();
  const query = useQuery(
    orpcQuery.projects.get.queryOptions({
      input: { projectId },
      ...workspacePolicy,
      select: (project) => {
        ProjectStatusSchema.parse(project.status);
        return project;
      },
    }),
  );
  return hydrated ? query : null;
}
export function useReport(projectId: string) {
  return useQuery(
    orpcQuery.participations.listHostedReport.queryOptions({
      input: { projectId },
      ...workspacePolicy,
    }),
  );
}
export function useRoster(partnershipId: string) {
  return useQuery(
    orpcQuery.participations.listPartnership.queryOptions({
      input: { partnershipId },
      ...workspacePolicy,
    }),
  );
}

export function useWorkspaceAction(pendingLabel?: string) {
  const notifications = useNotifications();
  const errorText = useApiErrorText();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (run: () => Promise<NotificationResult>) => run(),
    onMutate: () => notifications.begin(pendingLabel),
    onSettled: (result, error, _run, finish) => {
      finish?.(result ?? { type: "error", title: errorText(error) });
    },
    onError: async () => {
      await client.invalidateQueries({
        queryKey: orpcQuery.duplicateReviews.list.key(),
      });
    },
    onSuccess: () => invalidateWorkspaceData(client),
  });
}

export async function invalidateWorkspaceData(client: QueryClient) {
  const keys = [
    orpcQuery.projects.get.key(),
    orpcQuery.participations.key(),
    orpcQuery.duplicateReviews.list.key(),
    orpcQuery.projectPartnerships.key(),
    orpcQuery.projects.listPartner.key(),
    orpcQuery.projects.listHosted.key(),
    orpcQuery.projects.scopes.key(),
  ];
  await Promise.all(
    keys.map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}
