"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";

import {
  isOrganizationSwitchBlocked,
  reloadOrganizationPage,
  waitForOrganizationSwitch,
} from "@/features/organizations/organization-switch";
import { useNotifications } from "@/features/shell/components/notifications";
import { useApiErrorText } from "@/lib/orpc/use-api-error-text";

export function useOrganizationWriteFeedback(isSelected: () => boolean) {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  const errorText = useApiErrorText();
  const mounted = useRef(false);
  const [recovering, setRecovering] = useState(false);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function canPresentResult() {
    return (
      mounted.current && isSelected() && !isOrganizationSwitchBlocked(queryClient)
    );
  }

  async function showError(title: string) {
    if ((await waitForOrganizationSwitch(queryClient)) && canPresentResult()) {
      notifications.show({ type: "error", title });
    }
  }

  function recoverUnverifiedResult() {
    if (!canPresentResult()) return;
    // An older server may have committed the write without returning its scope.
    setRecovering(true);
    reloadOrganizationPage();
  }

  return {
    canPresentResult,
    recovering,
    recoverUnverifiedResult,
    showError,
    onError: (error: unknown) => showError(errorText(error)),
  };
}
