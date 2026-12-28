"use client";

import { useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import { PlusIcon } from "lucide-react";
import { createContext, use } from "react";

import { useOrganizationSwitchBlocked } from "@/features/organizations/organization-switch";
import { useHydrated } from "@/hooks/use-hydrated";

export type ProjectCreationSource = "header" | "empty";

export const ProjectCreation = createContext<{
  active: boolean;
  organizationId: string;
  open: (source: ProjectCreationSource) => void;
  close: () => void;
  setCloseBlocked: (blocked: boolean) => void;
} | null>(null);

export const createProjectActionClass =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50";

export const createProjectPrimaryClass =
  createProjectActionClass +
  " bg-primary text-primary-foreground enabled:hover:bg-primary/90";

export function NewProjectButton({ source }: { source: ProjectCreationSource }) {
  const projectCreation = use(ProjectCreation);
  const switchBlocked = useOrganizationSwitchBlocked();
  const hydrated = useHydrated();
  const t = useTranslations("projects.create");
  if (!projectCreation) return null;

  return (
    <Button
      type="button"
      data-project-create-trigger={source}
      data-testid={
        source === "header" ? "spa-new-project" : "spa-new-project-empty"
      }
      aria-controls={
        projectCreation.active ? "spa-create-project-form" : undefined
      }
      aria-expanded={projectCreation.active}
      disabled={!hydrated || switchBlocked}
      className={createProjectPrimaryClass}
      onClick={() => projectCreation.open(source)}
    >
      <PlusIcon aria-hidden className="size-4 shrink-0" />
      {t("title")}
    </Button>
  );
}
