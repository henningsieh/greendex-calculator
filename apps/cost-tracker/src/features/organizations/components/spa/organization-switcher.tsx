"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Menu,
  MenuContent,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { CheckIcon, ChevronDownIcon, LoaderCircleIcon } from "lucide-react";
import { useState } from "react";

import {
  isOrganizationSwitchBlocked,
  isOrganizationSwitchBlocking,
  organizationSwitchKey,
  reloadOrganizationPage,
} from "@/features/organizations/organization-switch";
import type { OrganizationMembershipSummary } from "@/features/organizations/types";
import { authClient } from "@/lib/auth-client";
import { EntityIcon } from "@/ui-sdk/entity-icon";

import motion from "@/ui-sdk/motion.module.css";

const itemClass =
  "flex min-h-9 items-center gap-2 rounded-md px-2.5 py-2 text-sm leading-tight outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:cursor-default data-disabled:opacity-60";

export function OrganizationSwitcher({
  activeOrganizationId,
  organizations,
}: {
  activeOrganizationId: string;
  organizations: OrganizationMembershipSummary[];
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("organizations.switcher");
  const [failed, setFailed] = useState(false);
  const mutation = useMutation({
    mutationKey: organizationSwitchKey,
    mutationFn: async (organizationId: string) => {
      // Success and unconfirmed outcomes both reload while the switch guard
      // is still active; a lost response does not imply the write failed.
      const result = await authClient.organization
        .setActive({ organizationId })
        .catch(() => null);
      const error = result?.error;
      if (!error) return;
      const { status } = error;
      if (status !== 400 && status !== 401 && status !== 403 && status !== 429)
        return;

      // Even a native rejection can clear the active Organization. Only
      // resume writes when a fresh session confirms the displayed scope.
      const session = await authClient
        .getSession({
          query: { disableCookieCache: true },
          fetchOptions: { cache: "no-store" },
        })
        .catch(() => null);
      if (session?.data?.session.activeOrganizationId === activeOrganizationId)
        throw error;
    },
  });
  const pendingId = isOrganizationSwitchBlocking(mutation.status)
    ? mutation.variables
    : null;
  const active = organizations.find(
    (organization) => organization.id === activeOrganizationId,
  );

  async function switchOrganization(organizationId: string) {
    if (
      organizationId === activeOrganizationId ||
      isOrganizationSwitchBlocked(queryClient)
    ) {
      return;
    }
    setFailed(false);
    try {
      await mutation.mutateAsync(organizationId);
      reloadOrganizationPage();
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="grid max-w-full gap-1">
      <Menu presentation="auto">
        <MenuTrigger
          aria-label={t("aria", {
            organization: active?.name ?? t("select"),
          })}
          data-testid="spa-organization-switcher"
          disabled={pendingId !== null}
          className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 data-open:bg-accent"
        >
          <EntityIcon entity="organization" className="size-4 shrink-0" />
          <span className="max-w-48 truncate">{active?.name ?? t("select")}</span>
          {pendingId !== null ? (
            <LoaderCircleIcon
              aria-hidden="true"
              className="size-4 shrink-0 motion-safe:animate-spin"
            />
          ) : (
            <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />
          )}
        </MenuTrigger>
        <MenuContent
          align="end"
          className={`${motion.popup} z-50 w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg`}
        >
          <MenuRadioGroup
            name="organization"
            value={activeOrganizationId}
            onValueChange={(organizationId) =>
              void switchOrganization(organizationId)
            }
          >
            {organizations.map((organization) => (
              <MenuRadioItem
                key={organization.id}
                value={organization.id}
                closeOnSelect
                data-testid={`spa-switch-organization-${organization.id}`}
                className={itemClass}
              >
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {organization.name}
                </span>
                <MenuItemIndicator className="static shrink-0 text-primary">
                  <CheckIcon aria-hidden="true" className="size-4" />
                </MenuItemIndicator>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
      {failed && (
        <p
          role="alert"
          data-switch-status="failed"
          className="text-sm text-destructive"
        >
          {t("failed")}
        </p>
      )}
    </div>
  );
}
