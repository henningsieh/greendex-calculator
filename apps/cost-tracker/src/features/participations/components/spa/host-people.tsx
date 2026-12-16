"use client";
import { useTranslations } from "@greendex/i18n/client";
import { useState } from "react";

import { CountryValue } from "@/ui-sdk/country-value";
import { Count } from "@/ui-sdk/data-value";

import { HostPeopleSkeleton } from "./host-people-skeleton";
import { Disclosure, LoadError, matches, Search } from "./panel-controls";
import { type Hosted, useReport } from "./workspace-data";

export function HostPeople({ project }: { project: Hosted }) {
  const t = useTranslations("participations");
  const [search, setSearch] = useState("");
  const report = useReport(project.id);
  if (report.isLoadingError) return <LoadError query={report} />;
  if (!report.data) return <HostPeopleSkeleton />;
  const groups = report.data.organizations
    .map((group) => ({
      ...group,
      participants: group.participants.filter((person) =>
        matches(search, person.displayName, person.email, group.name),
      ),
    }))
    .filter(
      (group) =>
        !search || group.participants.length || matches(search, group.name),
    );
  return (
    <>
      <Search label={t("joined.search")} value={search} onChange={setSearch} />
      {!groups.length && <p>{t(search ? "joined.noMatches" : "report.empty")}</p>}
      <div>
        {groups.map((group) => (
          <Disclosure
            key={group.id + Boolean(search)}
            initial={!!search || groups.length < 4}
            testId="people-group"
            title={group.name}
            meta={<Count value={group.participants.length} />}
          >
            <CountryValue code={group.country} />
            {!group.participants.length && (
              <p className="text-muted-foreground">{t("report.emptyGroup")}</p>
            )}
            <ul className="divide-y divide-border">
              {group.participants.map((person) => (
                <li
                  data-testid="host-person"
                  key={person.id}
                  className="space-y-1 py-3"
                >
                  <div className="font-medium">{person.displayName}</div>
                  <p className="text-xs text-muted-foreground">
                    {person.email ?? t("report.noEmail")}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <CountryValue
                      code={person.country}
                      fallback={t("report.notSet")}
                    />
                    <span
                      className={
                        person.agreement === "completed"
                          ? "text-success"
                          : "text-muted-foreground"
                      }
                    >
                      {t(
                        person.agreement === "completed"
                          ? "report.agreementCompleted"
                          : "report.agreementPending",
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </Disclosure>
        ))}
      </div>
      {report.isRefetchError && <LoadError query={report} />}
    </>
  );
}
