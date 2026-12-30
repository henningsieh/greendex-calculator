"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useDateFormat } from "@greendex/i18n/datetime/client";

import type { Outputs } from "@/lib/orpc/router";

export function ClaimHistory({
  events,
}: {
  events: Outputs["claims"]["getHistory"];
}) {
  const t = useTranslations("claims.review");
  const dateFormat = useDateFormat();
  return (
    <section
      aria-label={t("historyLabel")}
      data-testid="claim-history"
      className="space-y-3"
    >
      <h2 className="text-base font-semibold">{t("historyTitle")}</h2>
      {events.length === 0 ? (
        <p
          className="text-sm text-muted-foreground"
          data-testid="claim-history-empty"
        >
          {t("historyEmpty")}
        </p>
      ) : (
        <ol className="relative space-y-0 border-l border-border pl-5">
          {events.map((event, index) => (
            <li
              className="relative pb-5 last:pb-0"
              data-actor-id={event.actorUserId}
              data-history-event={event.eventType}
              key={`${event.actorUserId}-${event.occurredAt.toISOString()}-${index}`}
            >
              <span
                aria-hidden="true"
                className="absolute top-1.5 left-[-1.4rem] size-2 rounded-full bg-primary"
              />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p
                  className="text-sm font-medium"
                  data-message={`history.${event.eventType}`}
                >
                  {t(`history.${event.eventType}`)}
                </p>
                <time
                  className="font-mono text-xs text-muted-foreground"
                  dateTime={event.occurredAt.toISOString()}
                >
                  {dateFormat.format(event.occurredAt, "dateTime.short")}
                </time>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("actor")}{" "}
                <span className="font-mono" data-testid="history-actor">
                  {event.actorUserId}
                </span>
              </p>
              {event.reason && (
                <p
                  className="mt-2 text-sm wrap-anywhere"
                  data-testid="history-reason"
                >
                  {event.reason}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
