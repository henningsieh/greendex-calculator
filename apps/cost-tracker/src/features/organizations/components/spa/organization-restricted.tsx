"use client";

import { useTranslations } from "@greendex/i18n/client";

import { OrganizationSwitcher } from "@/features/organizations/components/spa/organization-switcher";
import type { OrganizationMembershipSummary } from "@/features/organizations/types";
import { EmptyState } from "@/ui-sdk/empty-state";
import { EntityIcon } from "@/ui-sdk/entity-icon";

/**
 * The Organization rail destination stays visible for every active Membership,
 * while staff management belongs to Owners and Admins. Tell everyone else who
 * can manage the active Organization instead of leaving the work area blank.
 */
export function OrganizationRestricted({
  activeOrganizationId,
  organizations,
  showSwitcher,
}: {
  activeOrganizationId: string;
  organizations: OrganizationMembershipSummary[];
  showSwitcher: boolean;
}) {
  const t = useTranslations("organizations");

  return (
    <div
      data-testid="spa-organization-restricted"
      className="@container/work h-full overflow-y-auto"
    >
      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-56">
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {t("page.title")}
            </h1>
          </div>
          {showSwitcher && (
            <OrganizationSwitcher
              activeOrganizationId={activeOrganizationId}
              organizations={organizations}
            />
          )}
        </header>
        <EmptyState
          icon={<EntityIcon entity="organization" />}
          title={t("page.restrictedTitle")}
          description={t("page.restrictedDescription")}
        />
      </div>
    </div>
  );
}
