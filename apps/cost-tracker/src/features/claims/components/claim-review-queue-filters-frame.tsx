import { useTranslations } from "@greendex/i18n/client";
import { ChevronDownIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const CLAIM_QUEUE_FILTER_IDS = {
  partner: "claim-partner-filter",
  sort: "claim-sort",
  pageSize: "claim-page-size",
} as const;

const fields = [
  { key: "partner", label: "partnerFilter" },
  { key: "sort", label: "sortLabel" },
  { key: "pageSize", label: "pageSize" },
] as const;

type FilterControls = {
  search: { value: string; onChange: (value: string) => void };
  disclosure: { open: boolean; count: number; onToggle: () => void };
} & Record<(typeof fields)[number]["key"], ReactNode>;

export function ClaimReviewQueueFiltersFrame({
  controls,
}: {
  controls?: FilterControls;
}) {
  const t = useTranslations("claims.queue");
  const disclosure = controls?.disclosure;
  const open = disclosure?.open ?? false;
  const searchId = controls ? "claim-queue-search" : "claim-queue-search-pending";
  const disclosureId = controls
    ? "claim-filter-more-body"
    : "claim-filter-more-body-pending";

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="grid min-w-0 gap-3 md:grid-cols-2 @4xl/content:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-2 @4xl/content:col-span-2">
          <Label htmlFor={searchId}>{t("searchLabel")}</Label>
          <div className="relative">
            <SearchIcon
              aria-hidden="true"
              className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              /* eslint-disable-next-line shadcn/no-restyle -- Search icon overlay requires matching input inset. */
              className="pl-9"
              id={searchId}
              data-testid={controls && "claim-queue-search"}
              disabled={!controls}
              onChange={
                controls &&
                ((event) => controls.search.onChange(event.target.value))
              }
              placeholder={t("searchPlaceholder")}
              value={controls?.search.value ?? ""}
            />
          </div>
        </div>
        <div className="max-md:block md:contents">
          <button
            aria-controls={disclosureId}
            aria-expanded={open}
            className="w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-2 text-left text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 max-md:flex md:hidden"
            disabled={!disclosure}
            onClick={disclosure?.onToggle}
            type="button"
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontalIcon aria-hidden="true" className="size-4" />
              {t("filters")}
              {disclosure && disclosure.count > 0 && (
                <span className="text-muted-foreground tabular-nums">
                  {disclosure.count}
                </span>
              )}
            </span>
            <ChevronDownIcon
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform",
                open && "rotate-180",
              )}
            />
          </button>
          <div
            className="max-md:mt-3 max-md:hidden max-md:gap-3 max-md:data-[open=true]:grid md:contents"
            data-open={open}
            id={disclosureId}
          >
            {fields.map(({ key, label }) => {
              const id = controls
                ? CLAIM_QUEUE_FILTER_IDS[key]
                : `${CLAIM_QUEUE_FILTER_IDS[key]}-pending`;
              return (
                <div className="flex min-w-0 flex-col gap-2" key={key}>
                  <Label htmlFor={id}>{t(label)}</Label>
                  {controls ? (
                    controls[key]
                  ) : (
                    <Select disabled>
                      <SelectTrigger className="w-full" id={id}>
                        <span
                          aria-hidden="true"
                          className="h-[.65em] w-1/2 rounded-sm bg-muted motion-safe:animate-pulse"
                          data-testid="loading-skeleton"
                        />
                      </SelectTrigger>
                    </Select>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
