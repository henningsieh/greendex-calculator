"use client";
import { useTranslations } from "@greendex/i18n/client";
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  createToaster,
} from "@ui-sdk/react/toast";
import {
  CircleCheckIcon,
  CircleAlertIcon,
  InfoIcon,
  LoaderCircleIcon,
  XIcon,
} from "lucide-react";
import { createContext, use, useEffect, useState, type ReactNode } from "react";

import { useApiErrorText } from "@/lib/orpc/use-api-error-text";
import { RefreshErrors } from "@/lib/tanstack-react-query/refresh-errors";

import styles from "./notifications.module.css";

export type NotificationResult =
  | string
  | {
      type: "warning" | "info" | "error";
      title: string;
      description?: ReactNode;
    };

function createNotifications() {
  const queue = createToaster({ duration: 4000 });
  function show(result: NotificationResult, id?: ReturnType<typeof queue>) {
    const message =
      typeof result === "string"
        ? { type: "success" as const, title: result }
        : result;
    const options = {
      ...message,
      duration: message.type === "success" ? 4000 : 7000,
    };
    if (id === undefined) queue(options);
    else queue.update(id, options);
  }
  function begin(title: string) {
    let id: ReturnType<typeof queue> | undefined;
    const timer = setTimeout(() => {
      id = queue.loading(title);
    }, 300);
    return (result: NotificationResult) => {
      clearTimeout(timer);
      show(result, id);
    };
  }
  return { queue, show, begin };
}

const Notifications = createContext<ReturnType<
  typeof createNotifications
> | null>(null);

export function useNotifications() {
  const t = useTranslations("shell.common");
  const notifications = use(Notifications);
  if (!notifications) throw new Error("Missing SPA notifications");
  return {
    show: notifications.show,
    begin: (message?: string) => notifications.begin(message ?? t("saving")),
  };
}

export function SpaNotifications({ children }: { children: ReactNode }) {
  const t = useTranslations("shell.common");
  const [notifications] = useState(createNotifications);
  const refreshErrors = use(RefreshErrors);
  const errorText = useApiErrorText();
  useEffect(() => {
    return refreshErrors?.subscribe((error, organizationFacts) =>
      notifications.show({
        type: "error",
        title: organizationFacts
          ? t("organizationTeamRefreshFailed")
          : errorText(error),
      }),
    );
  }, [errorText, notifications, refreshErrors, t]);
  useEffect(
    () => () => {
      notifications.queue.dismiss();
    },
    [notifications],
  );
  return (
    <Notifications value={notifications}>
      {children}
      <ToastRegion
        toaster={notifications.queue}
        aria-label={t("notifications")}
        side="bottom"
        align="end"
        maxVisible={3}
        expanded
        className={styles.region}
      >
        {(entry) => (
          <Toast
            className={styles.toast}
            data-testid="spa-notification"
            data-notification-type={entry.type}
          >
            {entry.type === "loading" ? (
              <LoaderCircleIcon
                aria-hidden
                className="text-primary motion-safe:animate-spin"
              />
            ) : entry.type === "success" ? (
              <CircleCheckIcon aria-hidden className="text-success" />
            ) : entry.type === "error" || entry.type === "warning" ? (
              <CircleAlertIcon
                aria-hidden
                className={
                  entry.type === "error" ? "text-destructive" : "text-primary"
                }
              />
            ) : (
              <InfoIcon aria-hidden className="text-primary" />
            )}
            <div className="min-w-0 text-sm wrap-anywhere">
              <ToastTitle className="font-medium" />
              <ToastDescription />
            </div>
            <ToastClose
              aria-label={t("dismiss")}
              className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <XIcon aria-hidden className="size-4" />
            </ToastClose>
          </Toast>
        )}
      </ToastRegion>
    </Notifications>
  );
}
