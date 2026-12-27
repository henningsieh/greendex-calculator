import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";

import { orpcQuery } from "@/lib/orpc/orpc";

import { invalidateWorkspaceData } from "./workspace-data";

it("refreshes independent workspace queries together and waits for the slowest", async () => {
  const client = new QueryClient();
  const slow = Promise.withResolvers<string>();
  const keys = [
    orpcQuery.projects.get.key(),
    orpcQuery.participations.key(),
    orpcQuery.duplicateReviews.list.key(),
    orpcQuery.projectPartnerships.key(),
    orpcQuery.projects.listPartner.key(),
    orpcQuery.projects.listHosted.key(),
    orpcQuery.projects.scopes.key(),
  ];
  const unsubscribe = keys.map((queryKey, index) =>
    new QueryObserver(client, {
      queryKey,
      initialData: "old",
      staleTime: Infinity,
      queryFn: () => (index === 0 ? slow.promise : Promise.resolve("new")),
    }).subscribe(() => {}),
  );

  try {
    const finished = vi.fn();
    const refresh = invalidateWorkspaceData(client).then(finished);
    expect(client.isFetching()).toBe(keys.length);
    await vi.waitFor(() => expect(client.isFetching()).toBe(1));
    expect(finished).not.toHaveBeenCalled();
    slow.resolve("new");
    await refresh;
    expect(keys.map((key) => client.getQueryData(key))).toEqual(
      keys.map(() => "new"),
    );
  } finally {
    slow.resolve("new");
    unsubscribe.forEach((stop) => stop());
    client.clear();
  }
});
