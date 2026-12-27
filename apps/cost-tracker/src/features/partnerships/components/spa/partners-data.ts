"use client";

import { useQuery } from "@tanstack/react-query";

import { workspacePolicy } from "@/features/participations/components/spa/workspace-data";
import { useHydrated } from "@/hooks/use-hydrated";
import { orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

type Assignment = Outputs["projectPartnerships"]["list"][number];

function groupPartners(assignments: Assignment[]) {
  const groups = new Map<
    string,
    {
      organization: Assignment;
      projects: Map<string, Assignment>;
    }
  >();
  for (const assignment of assignments) {
    const { organizationId, projectId, assignedAt } = assignment;
    const group = groups.get(organizationId) ?? {
      organization: assignment,
      projects: new Map<string, Assignment>(),
    };
    const previous = group.projects.get(projectId);
    if (!previous || assignedAt < previous.assignedAt) {
      group.projects.set(projectId, assignment);
    }
    groups.set(organizationId, group);
  }

  return Array.from(groups.values(), ({ organization, projects }) => {
    const { organizationId, organizationName, organizationCountry } =
      organization;
    const earliestAssignment = [...projects.values()].reduce(
      (earliest, { assignedAt }) =>
        assignedAt < earliest ? assignedAt : earliest,
      organization.assignedAt,
    );

    return {
      id: organizationId,
      name: organizationName,
      country: organizationCountry,
      earliestAssignment,
      projects: [...projects.values()],
    };
  });
}

export function usePartners() {
  const hydrated = useHydrated();
  return useQuery(
    orpcQuery.projectPartnerships.list.queryOptions({
      ...workspacePolicy,
      enabled: hydrated,
      select: groupPartners,
    }),
  );
}

export function usePartnerInvitations() {
  const hydrated = useHydrated();
  return useQuery(
    orpcQuery.projectPartnerships.listSetupLinks.queryOptions({
      ...workspacePolicy,
      enabled: hydrated,
    }),
  );
}
