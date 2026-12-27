import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";

import {
  LoadError,
  matches,
  Search,
} from "@/features/participations/components/spa/panel-controls";
import { workspacePolicy } from "@/features/participations/components/spa/workspace-data";
import { orpcQuery } from "@/lib/orpc/orpc";
import { Count } from "@/ui-sdk/data-value";
import { ListButton } from "@/ui-sdk/list-controls";

import { OrganizationPickerSkeleton } from "./organization-picker-skeleton";

const PAGE_SIZE = 10;
export function OrganizationPicker({
  hostingId,
  assigned,
  pending,
  onAssign,
  workspace = false,
}: {
  hostingId: string;
  assigned: ReadonlySet<string>;
  pending: boolean;
  onAssign: (organizationId: string) => void;
  workspace?: boolean;
}) {
  const t = useTranslations("partnerships");
  const options = useQuery(
    orpcQuery.organizations.listOptions.queryOptions(workspacePolicy),
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const available = options.data?.filter(
    (o) =>
      o.id !== hostingId && !assigned.has(o.id) && matches(search, o.name, o.id),
  );
  const total = available?.length ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
  const start = Math.min(page, lastPage) * PAGE_SIZE;
  return (
    <>
      <Search
        label={t("manager.organizationSearch")}
        testId={workspace ? "assign-search" : undefined}
        value={search}
        onChange={(value) => {
          setSearch(value);
          setPage(0);
        }}
      />
      {options.isLoadingError ? (
        <LoadError query={options} />
      ) : !available ? (
        <OrganizationPickerSkeleton />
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
                aria-label={t("actionsWorkspace.assignOrganization", {
                  organization: o.name,
                })}
                data-testid={
                  workspace ? `assign-organization-${o.id}` : undefined
                }
                disabled={pending}
                aria-busy={pending}
                onClick={() => onAssign(o.id)}
              >
                {t(pending ? "manager.assigning" : "manager.assign")}
              </ListButton>
            </div>
          ))}
        </>
      )}
      {options.isRefetchError && <LoadError query={options} />}
    </>
  );
}
