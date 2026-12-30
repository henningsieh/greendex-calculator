import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { ConfirmationProvider } from "@/features/shell/components/confirmation-provider";
import { SpaNotifications } from "@/features/shell/components/notifications";

export function renderPartnershipTest(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const withProviders = (child: ReactElement) => (
    <QueryClientProvider client={client}>
      <SpaNotifications>
        <ConfirmationProvider>{child}</ConfirmationProvider>
      </SpaNotifications>
    </QueryClientProvider>
  );
  const { rerender } = renderWithMessages(withProviders(ui));
  return {
    client,
    rerender: (child: ReactElement) => rerender(withProviders(child)),
  };
}
