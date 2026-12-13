"use client";
import { useTranslations } from "@greendex/i18n/client";
import { ChevronDownIcon, ChevronUpIcon, PlusIcon, XIcon } from "lucide-react";

import { DirectionArrow } from "@/features/projects/components/spa/sort-indicator";
import type { ProjectListState } from "@/features/projects/types";
import {
  DEFAULT_PROJECT_SORT,
  PROJECT_SORT_FIELDS,
} from "@/features/projects/validation-schemas";
import { Count } from "@/ui-sdk/data-value";
import { ListButton, ListPanelHeader } from "@/ui-sdk/list-controls";
import { useListReorder } from "@/ui-sdk/use-list-reorder";

type Order = ProjectListState["sort"];
function useFieldNames() {
  const t = useTranslations("projects.list");
  return {
    name: t("name"),
    status: t("statusFilter"),
    country: t("country"),
    location: t("location"),
    startDate: t("startDate"),
    endDate: t("endDate"),
  };
}

export function OrderSummary({ order }: { order: Order }) {
  const labels = useFieldNames();
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {order.map(({ field, direction }, i) => (
        <span
          key={field}
          className="inline-flex items-center gap-1 [&_svg]:size-3"
        >
          <Count value={i + 1} />
          {labels[field]}
          <DirectionArrow descending={direction === "desc"} />
        </span>
      ))}
    </span>
  );
}

export function ProjectOrder({
  order,
  change,
}: {
  order: Order;
  change: (value: Order | null) => void;
}) {
  const t = useTranslations("projects.list");
  const labels = useFieldNames();
  const list = useListReorder(order.map((rule) => rule.field).join(","));
  const isDefault =
    order.length === DEFAULT_PROJECT_SORT.length &&
    order.every(
      ({ field, direction }, index) =>
        field === DEFAULT_PROJECT_SORT[index]?.field &&
        direction === DEFAULT_PROJECT_SORT[index]?.direction,
    );
  const unused = PROJECT_SORT_FIELDS.filter(
    (field) => !order.some((rule) => rule.field === field),
  );
  function move(from: number, to: number) {
    const rule = order[from];
    if (!rule || !order[to]) return;
    const next = order.toSpliced(from, 1);
    next.splice(to, 0, rule);
    change(next);
  }
  return (
    <div className="space-y-2">
      <ListPanelHeader
        title={t("sortOrder")}
        action={t("resetSort")}
        disabled={isDefault}
        onReset={() => change(null)}
        testId="project-sort-reset"
      />
      <p className="max-w-prose text-xs/relaxed text-muted-foreground">
        {t("sortDescription")}
      </p>
      <ol ref={list} className="relative divide-y divide-border">
        {order.map(({ field, direction }, i) => {
          const asc = direction === "asc";
          const label = labels[field];
          const directionText =
            field === "status"
              ? asc
                ? t("statusOpenFirst")
                : t("statusArchivedFirst")
              : asc
                ? t("ascending")
                : t("descending");
          return (
            <li
              key={field}
              data-testid={`project-sort-rule-${field}`}
              className="flex flex-wrap items-center gap-2 py-2"
            >
              <span className="grid size-6 place-items-center rounded-md bg-muted">
                <Count value={i + 1} />
              </span>
              <span className="min-w-24 flex-1 text-sm font-medium wrap-anywhere">
                {label}
              </span>
              <ListButton
                className="border-border @md/content:min-w-36"
                data-testid={`project-sort-direction-${field}`}
                aria-label={
                  t("toggleSortDirection", { field: label }) +
                  ": " +
                  directionText
                }
                onClick={() =>
                  change(
                    order.map((item) =>
                      item.field === field
                        ? { field, direction: asc ? "desc" : "asc" }
                        : item,
                    ),
                  )
                }
              >
                <DirectionArrow descending={!asc} />
                {directionText}
              </ListButton>
              <div className="ms-auto flex gap-1">
                <ListButton
                  aria-label={t("moveSortUp", { field: label })}
                  data-testid={`project-sort-up-${field}`}
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                >
                  <ChevronUpIcon aria-hidden />
                </ListButton>
                <ListButton
                  aria-label={t("moveSortDown", { field: label })}
                  disabled={i === order.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ChevronDownIcon aria-hidden />
                </ListButton>
                <ListButton
                  aria-label={t("removeSort", { field: label })}
                  disabled={order.length === 1}
                  onClick={() =>
                    change(order.filter((item) => item.field !== field))
                  }
                >
                  <XIcon aria-hidden />
                </ListButton>
              </div>
            </li>
          );
        })}
      </ol>
      {unused.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span className="me-1 text-muted-foreground">{t("addSort")}</span>
          {unused.map((field) => (
            <ListButton
              key={field}
              data-testid={`project-sort-add-${field}`}
              className="text-primary"
              onClick={() => change([...order, { field, direction: "asc" }])}
            >
              <PlusIcon aria-hidden />
              {labels[field]}
            </ListButton>
          ))}
        </div>
      )}
    </div>
  );
}
