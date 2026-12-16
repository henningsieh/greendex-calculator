"use client";
import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@ui-sdk/react/input";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";

import { setupLinkPath, shareableEntryUrl } from "@/app/paths";
import { env } from "@/env";
import { useReadyOrganizationContext } from "@/features/organizations/organization-switch";
import {
  ConfirmRemovalButton,
  Disclosure,
  field,
  LoadError,
  matches,
  primary,
  Search,
  ShareLink,
} from "@/features/participations/components/spa/panel-controls";
import {
  type Hosted,
  useWorkspaceAction,
  workspacePolicy,
} from "@/features/participations/components/spa/workspace-data";
import { authClient } from "@/lib/auth-client";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import { DateValue, Count } from "@/ui-sdk/data-value";
import { ListButton } from "@/ui-sdk/list-controls";

import { ProjectPartnersSkeleton } from "./project-partners-skeleton";

export function Partners({ project }: { project: Hosted }) {
  const t = useTranslations("partnerships");
  const context = useReadyOrganizationContext();
  const allowed = (action: "create" | "delete") =>
    !!context?.role &&
    authClient.organization.checkRolePermission({
      role: context.role,
      permissions: { projectPartnership: [action] },
    });
  const create = allowed("create");
  const remove = allowed("delete");
  const action = useWorkspaceAction();
  return (
    <>
      {create && (
        <div>
          {!project.archived && (
            <Disclosure
              title={t("manager.assignExisting")}
              testId="assign-partner"
            >
              <Assign project={project} />
            </Disclosure>
          )}
          <Disclosure title={t("setup.title")} testId="setup-links">
            <Setup project={project} />
          </Disclosure>
        </div>
      )}
      {!project.partnerOrganizations.length && <p>{t("manager.none")}</p>}
      <ul className="divide-y divide-border">
        {project.partnerOrganizations.map((item) => (
          <li key={item.id} className="py-3">
            <p className="font-medium">{item.organizationName}</p>
            <DateValue value={item.assignedAt} />
            {remove && !project.archived && (
              <ConfirmRemovalButton
                testId="remove-project-partnership"
                pending={action.isPending}
                label={t("manager.remove")}
                title={t("confirmations.removePartnership.title")}
                confirmText={t("confirmations.removePartnership.execute")}
                description={t("confirmations.removePartnership.description", {
                  organization: item.organizationName,
                  project: project.name,
                })}
                onConfirm={() =>
                  action.mutate(async () => {
                    await orpc.projectPartnerships.remove({ id: item.id });
                    return t("manager.removed");
                  })
                }
              />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
const PAGE_SIZE = 10;
function Assign({ project }: { project: Hosted }) {
  const t = useTranslations("partnerships");
  const context = useReadyOrganizationContext();
  const options = useQuery(
    orpcQuery.organizations.listOptions.queryOptions(workspacePolicy),
  );
  const [search, setSearch] = useState("");
  const action = useWorkspaceAction();
  const [page, setPage] = useState(0);
  const assigned = new Set(
    project.partnerOrganizations.map((item) => item.organizationId),
  );
  const available = options.data?.filter(
    (o) =>
      o.id !== context?.organizationId &&
      !assigned.has(o.id) &&
      matches(search, o.name, o.id),
  );
  const total = available?.length ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
  const start = Math.min(page, lastPage) * PAGE_SIZE;
  return (
    <>
      <Search
        label={t("manager.organizationSearch")}
        value={search}
        onChange={(value) => {
          setSearch(value);
          setPage(0);
        }}
      />
      {options.isLoadingError ? (
        <LoadError query={options} />
      ) : !available ? (
        <ProjectPartnersSkeleton />
      ) : !available.length ? (
        <p>{t("manager.noOrganizations")}</p>
      ) : (
        <>
          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground" aria-live="polite">
                <Count value={start + 1} />–
                <Count value={Math.min(start + PAGE_SIZE, total)} /> /{" "}
                <Count value={total} />
              </span>
              <div className="flex gap-1">
                <ListButton
                  disabled={!start}
                  aria-label={t("manager.previousPage")}
                  onClick={() => setPage(start / PAGE_SIZE - 1)}
                >
                  <ChevronLeftIcon aria-hidden />
                </ListButton>
                <ListButton
                  disabled={page >= lastPage}
                  aria-label={t("manager.nextPage")}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRightIcon aria-hidden />
                </ListButton>
              </div>
            </div>
          )}
          {available.slice(start, start + PAGE_SIZE).map((o) => (
            <div key={o.id} className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-medium">{o.name}</span>
                <p className="font-mono text-xs text-muted-foreground">{o.id}</p>
              </div>
              <ListButton
                className="border-border"
                disabled={action.isPending}
                onClick={() =>
                  action.mutate(async () => {
                    await orpc.projectPartnerships.assign({
                      projectId: project.id,
                      organizationId: o.id,
                    });
                    return t("setup.created");
                  })
                }
              >
                {t("manager.assign")}
              </ListButton>
            </div>
          ))}
        </>
      )}
      {options.isRefetchError && <LoadError query={options} />}
    </>
  );
}
function Setup({ project }: { project: Hosted }) {
  const t = useTranslations("partnerships");
  const links = useQuery(
    orpcQuery.projectPartnerships.listSetupLinks.queryOptions(workspacePolicy),
  );
  const [email, setEmail] = useState("");
  const [fresh, setFresh] = useState<{ id: string; url: string }>();
  const action = useWorkspaceAction();
  const scoped = links.data?.filter((item) => item.projectId === project.id);
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {t("setup.existingLinksHint")}
      </p>
      {!project.archived && (
        <>
          <Input
            type="email"
            aria-label={t("setup.recipientEmail")}
            placeholder={t("setup.recipientEmail")}
            className={field}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <ListButton
            className={primary}
            disabled={!email.trim() || action.isPending}
            onClick={() =>
              action.mutate(async () => {
                const { id, secret } =
                  await orpc.projectPartnerships.createSetupLink({
                    projectId: project.id,
                    recipientEmail: email.trim(),
                  });
                setFresh({
                  id,
                  url: shareableEntryUrl(
                    setupLinkPath(id),
                    secret,
                    env.NEXT_PUBLIC_BASE_URL,
                  ),
                });
                setEmail("");
                return t("setup.linkCreated");
              })
            }
          >
            {t("setup.createLink")}
          </ListButton>
          {fresh && (
            <ShareLink
              key={fresh.id}
              label={t("setup.recipientLink")}
              url={fresh.url}
            />
          )}
        </>
      )}
      {links.isLoadingError ? (
        <LoadError query={links} />
      ) : !scoped ? (
        <ProjectPartnersSkeleton />
      ) : !scoped.length ? (
        <p>{t("setup.empty")}</p>
      ) : (
        scoped.map((item) => {
          const status = !item.enabled
            ? "closed"
            : item.consumedAt
              ? "used"
              : item.expired
                ? "expired"
                : "open";
          return (
            <div className="space-y-1 border-t border-border pt-3" key={item.id}>
              <p>{item.recipientEmail}</p>
              <p className="text-xs text-muted-foreground">
                {t(`setup.${status}`)} · {t("setup.expires")}{" "}
                <DateValue value={item.expiresAt} />
              </p>
              {status === "open" && !project.archived && (
                <ListButton
                  disabled={action.isPending}
                  onClick={() =>
                    action.mutate(async () => {
                      await orpc.projectPartnerships.disableSetupLink({
                        id: item.id,
                      });
                      if (fresh?.id === item.id) setFresh(undefined);
                      return t("setup.linkClosed");
                    })
                  }
                >
                  {t("setup.closeLink")}
                </ListButton>
              )}
            </div>
          );
        })
      )}
      {links.isRefetchError && <LoadError query={links} />}
    </>
  );
}
