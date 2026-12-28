import {
  QueryClient,
  QueryClientProvider,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { useState } from "react";
import { expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { AsyncRegion } from "@/ui-sdk/async-region";

function ServerContent({ payload }: { payload: Error | string }) {
  if (payload instanceof Error) throw payload;
  return <div data-testid="fresh-server-content">{payload}</div>;
}

it("requests and displays a fresh server result after Retry", async () => {
  const refresh = vi.fn();

  function Route() {
    const [payload, setPayload] = useState<Error | string>(
      () => new Error("Server access unavailable"),
    );
    return (
      <AppRouterContext.Provider
        value={{
          back: vi.fn(),
          forward: vi.fn(),
          push: vi.fn(),
          replace: vi.fn(),
          prefetch: vi.fn(),
          bfcacheId: "test",
          refresh() {
            refresh();
            setPayload("Resolved");
          },
        }}
      >
        <AsyncRegion recovery="server" fallback={null}>
          <ServerContent payload={payload} />
        </AsyncRegion>
      </AppRouterContext.Provider>
    );
  }

  renderWithMessages(<Route />, { onCaughtError: vi.fn() });
  fireEvent.click(await screen.findByTestId("async-region-retry"));
  expect(refresh).toHaveBeenCalledOnce();
  expect(await screen.findByTestId("fresh-server-content")).toBeVisible();
  expect(screen.queryByTestId("async-region-error")).not.toBeInTheDocument();
});

it("still retries a client query without requesting new server content", async () => {
  const refresh = vi.fn();
  const query = vi.fn().mockRejectedValueOnce(new Error("Query unavailable"));
  query.mockResolvedValue("Resolved");
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  function QueryContent() {
    const { data } = useSuspenseQuery({ queryKey: ["example"], queryFn: query });
    return <div data-testid="fresh-query-content">{data}</div>;
  }

  renderWithMessages(
    <AppRouterContext.Provider
      value={{
        back: vi.fn(),
        forward: vi.fn(),
        push: vi.fn(),
        replace: vi.fn(),
        prefetch: vi.fn(),
        bfcacheId: "test",
        refresh,
      }}
    >
      <QueryClientProvider client={client}>
        <AsyncRegion recovery="server" fallback={null}>
          <AsyncRegion>
            <QueryContent />
          </AsyncRegion>
        </AsyncRegion>
      </QueryClientProvider>
    </AppRouterContext.Provider>,
    { onCaughtError: vi.fn() },
  );
  fireEvent.click(await screen.findByTestId("async-region-retry"));
  expect(await screen.findByTestId("fresh-query-content")).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
});
