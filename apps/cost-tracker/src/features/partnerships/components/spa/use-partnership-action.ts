import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";

import {
  isOrganizationSwitchBlocked,
  waitForOrganizationSwitch,
} from "@/features/organizations/organization-switch";
import { invalidateWorkspaceData } from "@/features/participations/components/spa/workspace-data";
import { useNotifications } from "@/features/shell/components/notifications";
import { orpcQuery } from "@/lib/orpc/orpc";
import { useApiErrorText } from "@/lib/orpc/use-api-error-text";

export function usePartnershipAction() {
  const client = useQueryClient();
  const notifications = useNotifications();
  const errorText = useApiErrorText();
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const [isPending, setPending] = useState(false);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const isCurrent = () => mounted.current && !isOrganizationSwitchBlocked(client);

  async function run<Result>({
    request,
    success,
    onSuccess,
    onRefreshed,
    isRelevant = () => true,
  }: {
    request: () => Promise<Result>;
    success: string;
    onSuccess?: (result: Result) => void;
    onRefreshed?: () => void;
    isRelevant?: () => boolean;
  }) {
    if (inFlight.current || !isCurrent()) return;
    inFlight.current = true;
    setPending(true);
    try {
      const result = await request();
      if (isCurrent() && isRelevant()) {
        onSuccess?.(result);
        notifications.show(success);
      }
      if (await waitForOrganizationSwitch(client)) {
        await invalidateWorkspaceData(client);
        if (onRefreshed && isCurrent() && isRelevant()) onRefreshed();
      }
    } catch (error) {
      if (isCurrent() && isRelevant()) {
        notifications.show({ type: "error", title: errorText(error) });
      }
      if (await waitForOrganizationSwitch(client)) {
        await client.invalidateQueries({
          queryKey: orpcQuery.duplicateReviews.list.key(),
        });
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return { isPending, run };
}
