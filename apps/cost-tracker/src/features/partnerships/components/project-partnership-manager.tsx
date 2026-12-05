"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { MoreHorizontalIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { Suspense, useDeferredValue, useMemo, useState } from "react";

import { projectPath } from "@/app/paths";
import { ArchivedActionExplanation } from "@/components/archived-action-explanation";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { EntityIcon } from "@/components/entity-icon";
import { ErrorPresentation } from "@/components/error-presentation/error-presentation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PartnershipShortcutLinks } from "@/features/partnerships/components/partnership-actions";
import { Link } from "@/lib/i18n/routing";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import { viewTransitionType } from "@/lib/view-transitions";

import { invalidatePartnershipProjectData } from "./invalidate-partnership-data";

interface PartnershipFeedback {
  message: React.ReactNode;
  status: "success" | "error";
}

function mutationMessage(error: unknown) {
  return <ErrorPresentation error={error} />;
}

export function ProjectPartnershipManager({
  canCreate = false,
  canRemove = false,
}: {
  canCreate?: boolean;
  canRemove?: boolean;
}) {
  const queryClient = useQueryClient();
  const t = useTranslations("partnerships");
  const dateFormat = useDateFormat();
  const { confirm, dialog } = useConfirmDialog();
  const { data: partnerships } = useSuspenseQuery(
    orpcQuery.projectPartnerships.list.queryOptions({
      meta: { costTrackerORPC: true },
      // A failed refetch must reach the page boundary even when a list is
      // cached: access can be revoked mid-session, and the denial fallback
      // is the only wall this page has.
      throwOnError: true,
    }),
  );
  const [feedback, setFeedback] = useState<PartnershipFeedback | undefined>();
  const [filter, setFilter] = useState("");
  const deferredFilter = useDeferredValue(filter.trim().toLowerCase());

  const removeMutation = useMutation({
    mutationFn: (id: string) => orpc.projectPartnerships.remove({ id }),
    onSuccess: async () => {
      setFeedback({
        message: t("manager.removed"),
        status: "success",
      });
      await invalidatePartnershipProjectData(queryClient);
    },
    onError: (error) => {
      setFeedback({ message: mutationMessage(error), status: "error" });
    },
  });

  const projectCount = useMemo(
    () => new Set(partnerships.map((item) => item.projectId)).size,
    [partnerships],
  );

  const groups = useMemo(() => {
    const visible = deferredFilter
      ? partnerships.filter(
          (item) =>
            item.organizationName.toLowerCase().includes(deferredFilter) ||
            item.projectName.toLowerCase().includes(deferredFilter),
        )
      : partnerships;
    const byProject = new Map<
      string,
      {
        projectId: string;
        projectName: string;
        items: typeof visible;
      }
    >();
    for (const item of visible) {
      const group = byProject.get(item.projectId);
      if (group) group.items.push(item);
      else
        byProject.set(item.projectId, {
          projectId: item.projectId,
          projectName: item.projectName,
          items: [item],
        });
    }
    return [...byProject.values()].sort((a, b) =>
      a.projectName.localeCompare(b.projectName),
    );
  }, [partnerships, deferredFilter]);

  return (
    <section aria-label={t("manager.current")} className="space-y-4">
      {dialog}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl">{t("manager.current")}</h2>
          {partnerships.length > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              {t("manager.summary", {
                partnershipCount: partnerships.length,
                projectCount,
              })}
            </p>
          )}
        </div>
        {partnerships.length > 0 && (
          <div className="grid gap-2">
            <Label className="sr-only" htmlFor="partnership-filter">
              {t("manager.searchLabel")}
            </Label>
            <div className="relative">
              <SearchIcon
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                /* eslint-disable-next-line shadcn/no-restyle -- Search icon overlay requires matching input inset. */
                className="w-full pl-9 sm:w-64"
                data-testid="partnership-filter"
                id="partnership-filter"
                onChange={(event) => setFilter(event.target.value)}
                placeholder={t("manager.searchPlaceholder")}
                type="search"
                value={filter}
              />
            </div>
          </div>
        )}
      </div>
      {feedback && (
        <div
          aria-live="polite"
          className="text-sm"
          data-testid="partnership-feedback"
          data-state={feedback.status}
        >
          {feedback.message}
        </div>
      )}
      {partnerships.length === 0 ? (
        <Empty data-testid="partnerships-empty" variant="outlined">
          <EmptyMedia variant="icon">
            <EntityIcon entity="partner" className="size-5" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyDescription>
              {canCreate ? (
                <Suspense fallback={t("manager.none")}>
                  <PartnershipShortcutLinks />
                </Suspense>
              ) : (
                t("manager.none")
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : groups.length === 0 ? (
        <p
          data-testid="partnerships-no-results"
          className="rounded-2xl border p-8 text-center text-muted-foreground"
        >
          {t("manager.emptySearch")}
        </p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {groups.map((group) => (
            <li key={group.projectId}>
              <Card data-testid={`partnership-project-${group.projectId}`}>
                <CardHeader>
                  <div className="flex min-w-0 items-center gap-3">
                    <EntityIcon
                      entity="project"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <CardTitle as="h3" className="min-w-0">
                      <Link
                        className="block wrap-break-word underline-offset-4 hover:underline hover:decoration-brand hover:decoration-2"
                        href={projectPath(group.projectId)}
                        data-testid={`open-partnership-project-${group.projectId}`}
                        transitionTypes={[viewTransitionType.forward]}
                      >
                        {group.projectName}
                      </Link>
                    </CardTitle>
                  </div>
                  <CardAction>
                    <Badge variant="ember-pill">
                      {t("manager.partnersCount", {
                        count: group.items.length,
                      })}
                    </Badge>
                  </CardAction>
                </CardHeader>
                <CardContent>
                  <ul className="grid gap-3">
                    {group.items.map((partnership) => (
                      <li
                        className="flex items-start gap-3"
                        data-testid={`partnership-row-${partnership.id}`}
                        key={partnership.id}
                      >
                        <EntityIcon
                          entity="partner"
                          className="mt-1 size-4 shrink-0 text-muted-foreground"
                        />
                        <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
                          <p className="min-w-0 font-medium wrap-anywhere sm:flex-1">
                            {partnership.organizationName}
                          </p>
                          <time
                            className="block text-sm text-muted-foreground"
                            dateTime={partnership.assignedAt.toISOString()}
                          >
                            {t("manager.since", {
                              date: dateFormat.format(
                                partnership.assignedAt,
                                "date.medium",
                              ),
                            })}
                          </time>
                        </div>
                        {canRemove && (
                          <div className="flex shrink-0 items-center gap-1">
                            {partnership.costTrackerArchived && (
                              <ArchivedActionExplanation variant="icon" />
                            )}
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                render={
                                  <Button
                                    aria-label={t("manager.assignmentActions")}
                                    disabled={removeMutation.isPending}
                                    data-testid={`partnership-actions-${partnership.id}`}
                                    size="icon-sm"
                                    type="button"
                                    variant="ghost"
                                  />
                                }
                              >
                                <MoreHorizontalIcon aria-hidden="true" />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  data-testid={`remove-partnership-${partnership.id}`}
                                  disabled={
                                    removeMutation.isPending ||
                                    partnership.costTrackerArchived
                                  }
                                  variant="destructive"
                                  onClick={async () => {
                                    if (
                                      await confirm({
                                        title: t(
                                          "confirmations.removePartnership.title",
                                        ),
                                        description: t(
                                          "confirmations.removePartnership.description",
                                          {
                                            organization:
                                              partnership.organizationName,
                                            project: partnership.projectName,
                                          },
                                        ),
                                        confirmText: t(
                                          "confirmations.removePartnership.execute",
                                        ),
                                        isDestructive: true,
                                      })
                                    ) {
                                      setFeedback(undefined);
                                      removeMutation.mutate(partnership.id);
                                    }
                                  }}
                                >
                                  <Trash2Icon aria-hidden="true" />
                                  {t("confirmations.removePartnership.execute")}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
