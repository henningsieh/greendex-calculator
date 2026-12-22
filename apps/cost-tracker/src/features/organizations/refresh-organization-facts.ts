import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { waitForOrganizationSwitch } from "@/features/organizations/organization-switch";

export function organizationFactsAreCurrent(
  client: QueryClient,
  queryKey: QueryKey,
) {
  const state = client.getQueryState(queryKey);
  return state?.status === "success" && !state.isInvalidated;
}

export async function refreshOrganizationFacts(
  client: QueryClient,
  queryKey: QueryKey,
  acknowledgeWrite: () => void,
) {
  if (!(await waitForOrganizationSwitch(client))) return false;
  // The write is committed even if the following read fails.
  acknowledgeWrite();
  try {
    await client.invalidateQueries(
      { queryKey, exact: true },
      { throwOnError: true },
    );
    // A paused or inactive refetch can resolve without clearing invalidation.
    return organizationFactsAreCurrent(client, queryKey);
  } catch {
    // The query cache reports refresh errors. Leave the last verified data in place.
    return false;
  }
}
