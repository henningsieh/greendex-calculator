"use client";
import { useLocale, useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useParticipantEntryAccess } from "@/features/participant-onboarding/hooks/use-participant-entry-access";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import { CountryValue } from "@/ui-sdk/country-value";
import { Count } from "@/ui-sdk/data-value";
import { getEUCountryOptions } from "@/ui-sdk/eu-country-names";
import { FilterSelect } from "@/ui-sdk/filter-select";
import { ListButton } from "@/ui-sdk/list-controls";

import { Organizers } from "./group-organizers";
import {
  ConfirmRemovalButton,
  Disclosure,
  LoadError,
  matches,
  Search,
} from "./panel-controls";
import {
  PartnerPeopleSkeleton,
  PartnerManagementSkeleton,
} from "./partner-people-skeleton";
import { Invitations, Reviews } from "./partner-tasks";
import {
  type Partner,
  type Roster,
  useRoster,
  useWorkspaceAction,
  workspacePolicy,
} from "./workspace-data";

export function PartnerPeople({
  project,
  manage,
}: {
  project: Partner;
  manage: boolean;
}) {
  const t = useTranslations("participations");
  const partnershipId = project.partnership.id;
  const query = useRoster(partnershipId);
  const access = useParticipantEntryAccess(query.data?.entryContext);
  if (query.isLoadingError) return <LoadError query={query} />;
  if (!query.data)
    return manage ? <PartnerManagementSkeleton /> : <PartnerPeopleSkeleton />;
  const data = query.data;
  const editable = access.permitted && !project.archived && !data.projectArchived;
  const section = manage ? (
    <div data-testid="partner-tools">
      {!access.permitted && <p>{t("feedback.accessDenied")}</p>}
      {editable && (
        <Disclosure title={t("page.addUser")} testId="add-registered">
          <Registered partnershipId={partnershipId} />
        </Disclosure>
      )}
      <Disclosure
        title={t("surface.tabs.invitations")}
        testId="manage-invitations"
        meta={
          <Count
            value={data.invitations.length + data.registrationLinks.length}
          />
        }
      >
        <Invitations
          partnershipId={partnershipId}
          data={data}
          editable={editable}
        />
      </Disclosure>
      {access.permitted && data.organizers && (
        <Disclosure
          title={t("page.groupOrganizers")}
          testId="manage-organizers"
          meta={
            <span data-count={data.organizers.length}>
              <Count value={data.organizers.length} />
            </span>
          }
        >
          <Organizers
            partnershipId={partnershipId}
            organizationId={query.data.entryContext.partnerOrganizationId}
            editable={editable}
            assigned={data.organizers}
          />
        </Disclosure>
      )}
      <Reviews partnershipId={partnershipId} editable={editable} />
    </div>
  ) : (
    <Joined
      data={data}
      permitted={access.permitted}
      editable={editable}
      partnershipId={partnershipId}
    />
  );
  return (
    <>
      {section}
      {query.isRefetchError && <LoadError query={query} />}
    </>
  );
}

function Registered({ partnershipId }: { partnershipId: string }) {
  const t = useTranslations("participations");
  const [search, setSearch] = useState("");
  const action = useWorkspaceAction();
  const results = useQuery(
    orpcQuery.participations.searchOnboarded.queryOptions({
      input: { partnershipId, search: search.trim() },
      ...workspacePolicy,
      enabled: !!search.trim(),
    }),
  );
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {t("page.addUserDescription")}
      </p>
      <Search label={t("page.searchBy")} value={search} onChange={setSearch} />
      {search.trim() &&
        (results.isLoadingError ? (
          <LoadError query={results} />
        ) : !results.data ? (
          <PartnerPeopleSkeleton />
        ) : !results.data.length ? (
          <p>{t("joined.noMatches")}</p>
        ) : (
          results.data.map((user) => (
            <div
              key={user.id}
              className="flex items-center justify-between gap-2"
            >
              {user.name}
              <ListButton
                className="border-border"
                disabled={action.isPending}
                onClick={() =>
                  action.mutate(async () => {
                    await orpc.participations.create({
                      partnershipId,
                      userId: user.id,
                    });
                    setSearch("");
                    return t("feedback.participationAdded");
                  })
                }
              >
                {t("page.add")}
              </ListButton>
            </div>
          ))
        ))}
      {results.isRefetchError && <LoadError query={results} />}
    </>
  );
}

const filters = [
  "all",
  "current",
  "outdated",
  "missing",
  "unavailable",
  "unknown",
] as const;
function Joined({
  data,
  permitted,
  editable,
  partnershipId,
}: {
  data: Roster;
  permitted: boolean;
  editable: boolean;
  partnershipId: string;
}) {
  const t = useTranslations("participations");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const action = useWorkspaceAction();
  const progress = useQuery(
    orpcQuery.participations.listOnboardingProgress.queryOptions({
      input: { partnershipId },
      ...workspacePolicy,
      enabled: permitted && !!data.participations.length,
    }),
  );
  const agreements = new Map(
    permitted && progress.data
      ? progress.data.map((row) => [row.participationId, row.agreement])
      : [],
  );
  const rows = data.participations.filter(
    (person) =>
      matches(search, person.displayName, person.email) &&
      (!agreements.size ||
        filter === "all" ||
        filter === (agreements.get(person.id) ?? "unknown")),
  );
  return (
    <>
      <Search label={t("joined.search")} value={search} onChange={setSearch} />
      {permitted && progress.isError && <LoadError query={progress} />}
      {!!agreements.size && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {t("joined.agreement")}
          <FilterSelect
            testId="agreement-filter"
            ariaLabel={t("joined.agreement")}
            options={filters.map((value) => ({
              value,
              label: t(`joined.agreementStatus.${value}`),
            }))}
            value={filter}
            onChange={setFilter}
          />
        </div>
      )}
      {!rows.length && (
        <p>
          {t(data.participations.length ? "joined.noMatches" : "joined.empty")}
        </p>
      )}
      <div data-testid="partner-roster">
        {rows.map((person) => {
          const status = agreements.get(person.id) ?? "unknown";
          return (
            <Disclosure
              testId="partner-person"
              key={person.id}
              title={person.displayName}
              meta={
                !!agreements.size && (
                  <span className="text-xs font-normal text-muted-foreground">
                    {t(`joined.agreementStatus.${status}`)}
                  </span>
                )
              }
            >
              <p>{person.email ?? t("details.noEmail")}</p>
              <CountryValue
                code={person.country}
                fallback={t("details.notSet")}
              />
              {editable && (
                <>
                  <Correction
                    key={person.country}
                    person={person}
                    partnershipId={partnershipId}
                  />
                  <ConfirmRemovalButton
                    label={t("surface.remove")}
                    title={t("confirmations.removeParticipation.title")}
                    confirmText={t("confirmations.removeParticipation.execute")}
                    description={t(
                      "confirmations.removeParticipation.description",
                      { participant: person.displayName },
                    )}
                    pending={action.isPending}
                    onConfirm={() =>
                      action.mutate(async () => {
                        await orpc.participations.remove({
                          partnershipId,
                          id: person.id,
                        });
                        return t("feedback.participationRemoved");
                      })
                    }
                  />
                </>
              )}
            </Disclosure>
          );
        })}
      </div>
    </>
  );
}

function Correction({
  person,
  partnershipId,
}: {
  person: Roster["participations"][number];
  partnershipId: string;
}) {
  const locale = useLocale();
  const t = useTranslations("participations");
  const options = getEUCountryOptions(locale);
  const [country, setCountry] = useState(
    options.find((o) => o.code === person.country)?.code ?? "",
  );
  const action = useWorkspaceAction();
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <FilterSelect
          className="h-9 max-w-full"
          testId="participation-country"
          ariaLabel={t("details.country")}
          value={country}
          options={[
            { value: "", label: t("details.notSet") },
            ...options.map((o) => ({ value: o.code, label: o.label })),
          ]}
          onChange={setCountry}
        />
        <ListButton
          className="border-border"
          disabled={country === (person.country ?? "") || action.isPending}
          onClick={() =>
            action.mutate(async () => {
              await orpc.participations.update({
                partnershipId,
                id: person.id,
                country: country || null,
              });
              return t("details.countrySaved");
            })
          }
        >
          {t("details.correctCountry")}
        </ListButton>
      </div>
    </>
  );
}
