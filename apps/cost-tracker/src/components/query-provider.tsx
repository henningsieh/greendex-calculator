"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";

import { ErrorPresentation } from "@/components/error-presentation/error-presentation";
import { toast } from "@/components/ui/toast";
import { createORPCErrorToastGrouper } from "@/lib/orpc/error-toast-grouping";
import { createQueryClient } from "@/lib/tanstack-react-query/client";
import {
  createRefreshErrors,
  RefreshErrors,
} from "@/lib/tanstack-react-query/refresh-errors";

const ReactQueryDevtools = dynamic(
  () =>
    import("@tanstack/react-query-devtools").then(
      (module) => module.ReactQueryDevtools,
    ),
  { ssr: false },
);

const subscribeToHydration = () => () => undefined;

function QueryDevtools() {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );

  // Keep the browser-only bailout out of Next.js instant validation.
  return hydrated ? <ReactQueryDevtools initialIsOpen={false} /> : null;
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [refreshErrors] = useState(createRefreshErrors);
  const [queryClient] = useState(() => {
    const errorToastGrouper = createORPCErrorToastGrouper();

    return createQueryClient({
      onError(error, query) {
        if (
          query.options.meta?.costTrackerORPC !== true ||
          query.state.data === undefined ||
          !errorToastGrouper.shouldShow(error)
        ) {
          return;
        }

        if (refreshErrors.report(error, query.meta?.organizationFacts === true))
          return;
        toast.add({
          description: <ErrorPresentation error={error} />,
          title: "Could not refresh data",
          type: "error",
        });
      },
    });
  });

  return (
    <QueryClientProvider client={queryClient}>
      <RefreshErrors value={refreshErrors}>{children}</RefreshErrors>
      <QueryDevtools />
    </QueryClientProvider>
  );
}
