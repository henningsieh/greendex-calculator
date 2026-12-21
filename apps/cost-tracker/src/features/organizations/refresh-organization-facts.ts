import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { waitForOrganizationSwitch } from "@/features/organizations/organization-switch";

export async function refreshOrganizationFacts(
  client: QueryClient,
  queryKey: QueryKey,
) {
  if (!(await waitForOrganizationSwitch(client))) return false;
  try {
    await client.invalidateQueries(
      { queryKey, exact: true },
      { throwOnError: true },
    );
    return true;
  } catch {
    // The query cache reports refresh errors. Leave the last verified data in place.
    return false;
  }
}
