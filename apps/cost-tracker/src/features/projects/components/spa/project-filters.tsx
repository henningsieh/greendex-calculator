"use client";
import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";

import { PartnerChoicesSkeleton } from "@/features/projects/components/spa/project-filters-skeleton";
import {
  getProjectPartnerFilterQueryOptions,
  normalizeProjectListState,
  loadProjectListSearchParams,
} from "@/features/projects/list-query-options";
import {
  PROJECT_STATUSES,
  type ProjectListState,
  type ProjectListQueryState,
} from "@/features/projects/types";
import { DateField } from "@/ui-sdk/date-field";
import { ListButton, ListChoice, ListPanelHeader } from "@/ui-sdk/list-controls";

export type UpdateRegister = (
  patch: Partial<{
    [K in keyof ProjectListQueryState[0]]: ProjectListQueryState[0][K] | null;
  }>,
) => void;

function PartnerChoices({
  selected,
  update,
}: {
  selected: string[];
  update: UpdateRegister;
}) {
  const t = useTranslations("projects");
  const query = useQuery(
    getProjectPartnerFilterQueryOptions(
      normalizeProjectListState(loadProjectListSearchParams({})),
    ),
  );
  if (query.isPending) return <PartnerChoicesSkeleton />;
  const options = query.data?.partnerOptions;
  if (!options?.length && !selected.length && !query.isError) return null;
  return (
    <section aria-label={t("list.partnerOrganizations")} className="min-w-0">
      <h4 className="text-sm font-medium">{t("list.partnerOrganizations")}</h4>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>{t("list.partnerFilterHelp")}</p>
        {selected.length > 0 && (
          <ListButton onClick={() => update({ partnerOrganizationIds: null })}>
            {t("list.clearPartners")}
          </ListButton>
        )}
      </div>
      {query.isError && (
        <ListButton onClick={() => void query.refetch()}>
          {t("list.refresh")}
        </ListButton>
      )}
      <div className="grid max-h-52 overflow-y-auto @lg/content:grid-cols-2 @4xl/content:grid-cols-3">
        {options?.map(({ id, name }) => (
          <ListChoice
            key={id}
            checked={selected.includes(id)}
            disabled={!selected.includes(id) && selected.length >= 20}
            onChange={(checked) =>
              update({
                partnerOrganizationIds: checked
                  ? [...selected, id]
                  : selected.filter((value) => value !== id),
              })
            }
          >
            {name}
          </ListChoice>
        ))}
      </div>
    </section>
  );
}

export function ProjectFilters({
  state,
  url,
  clear,
  canClear,
  update,
}: {
  state: ProjectListState;
  url: ProjectListQueryState[0];
  clear: () => void;
  canClear: boolean;
  update: UpdateRegister;
}) {
  const t = useTranslations("projects");

  return (
    <div className="space-y-4">
      <ListPanelHeader
        title={t("list.filters")}
        action={t("list.clearFilters")}
        disabled={!canClear}
        onReset={clear}
        testId="register-clear"
      />
      <section
        aria-label={t("list.statusFilter")}
        data-testid="project-status-options"
      >
        <h4 className="text-sm font-medium">{t("list.statusFilter")}</h4>
        <div className="flex flex-wrap items-center gap-x-2">
          {PROJECT_STATUSES.map((status) => (
            <ListChoice
              key={status}
              testId={`project-status-option-${status}`}
              checked={state.status.includes(status)}
              onChange={(checked) =>
                update({
                  status: checked
                    ? [...state.status, status]
                    : state.status.length === 1
                      ? [...PROJECT_STATUSES]
                      : state.status.filter((s) => s !== status),
                })
              }
            >
              {t(`list.status.${status}`)}
            </ListChoice>
          ))}
          <ListButton
            data-testid="project-status-select-all"
            onClick={() => update({ status: [...PROJECT_STATUSES] })}
          >
            {t("list.statusAll")}
          </ListButton>
        </div>
      </section>
      <div className="grid gap-3 @md/content:grid-cols-2">
        {(["dateFrom", "dateTo"] as const).map((key) => (
          <DateField
            key={key}
            testId={key}
            label={
              key === "dateFrom" ? t("list.activeAfter") : t("list.activeBefore")
            }
            value={url[key]}
            onChange={(value) => update({ [key]: value })}
          />
        ))}
      </div>
      {url.dateFrom && url.dateTo && url.dateFrom > url.dateTo && (
        <p role="alert" className="text-sm text-destructive">
          {t("create.errors.endBeforeStart")}
        </p>
      )}
      {state.scope === "hosted" && (
        <PartnerChoices selected={state.partnerOrganizationIds} update={update} />
      )}
    </div>
  );
}
