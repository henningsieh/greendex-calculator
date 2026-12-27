import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { ChevronDownIcon } from "lucide-react";

import { LoadError } from "@/features/participations/components/spa/panel-controls";
import { workspacePolicy } from "@/features/participations/components/spa/workspace-data";
import { orpcQuery } from "@/lib/orpc/orpc";

import { PartnerActionProjectPickerSkeleton } from "./partner-action-project-picker-skeleton";

export function useHostedProjectOptions() {
  return useQuery(
    orpcQuery.projects.listHostedOptions.queryOptions(workspacePolicy),
  );
}

export function PartnerActionProjectPicker({
  query,
  excluded,
  kind,
  projectId,
  onChange,
  pending,
}: {
  query: ReturnType<typeof useHostedProjectOptions>;
  excluded?: ReadonlySet<string>;
  kind: "assign" | "invite";
  projectId: string | null;
  onChange: (id: string | null) => void;
  pending: boolean;
}) {
  const t = useTranslations("partnerships");
  if (query.isLoadingError) return <LoadError query={query} />;
  if (!query.data) return <PartnerActionProjectPickerSkeleton />;
  const projects = query.data.filter(({ id }) => !excluded?.has(id));
  return (
    <>
      {projects.length ? (
        <Field className="flex min-w-0 flex-col gap-1">
          <FieldLabel>{t("setup.hostedProject")}</FieldLabel>
          <Select
            items={projects.map(({ id, name }) => ({ value: id, label: name }))}
            value={projectId}
            onValueChange={(id) => onChange(typeof id === "string" ? id : null)}
            disabled={pending}
            placeholder={t("actionsWorkspace.chooseProject")}
          >
            <SelectTrigger
              data-testid={`${kind}-project`}
              className="flex min-h-9 min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 text-start text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <SelectValue className="min-w-0 truncate" />
              <ChevronDownIcon aria-hidden className="size-4 shrink-0" />
            </SelectTrigger>
            <SelectContent className="max-h-(--available-height) w-(--anchor-width) overflow-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg">
              {projects.map(({ id, name }) => (
                <SelectItem
                  key={id}
                  value={id}
                  data-testid={`${kind}-project-${id}`}
                  className="rounded-md px-2.5 py-1.5 text-sm wrap-anywhere data-highlighted:bg-accent data-selected:font-semibold"
                >
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : (
        <p>{t("actionsWorkspace.noEligibleProjects")}</p>
      )}
      {query.isRefetchError && <LoadError query={query} />}
    </>
  );
}
