import { useTranslations } from "@greendex/i18n/client";
import type { ComponentProps, ReactNode } from "react";

import { BadgeSkeleton } from "@/components/badge-skeleton";
import { CountryValue } from "@/components/country-value";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { FieldLineSkeleton } from "@/features/participations/components/field-line-skeleton";
import { ParticipantCard } from "@/features/participations/components/participant-card";
import type { Outputs } from "@/lib/orpc/router";

export function JoinedParticipantsSection({
  count,
  projectName,
  children,
}: {
  count: number | undefined;
  projectName: string | undefined;
  children: ReactNode;
}) {
  const t = useTranslations("participations");
  return (
    <section data-testid="joined-participants" className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{t("joined.title")}</h2>
      {count !== 0 && (
        <p
          data-testid="joined-participations-count"
          className="text-sm text-muted-foreground"
        >
          {count == null || projectName == null ? (
            <FieldLineSkeleton className="w-56" />
          ) : (
            t("joined.count", { count, project: projectName })
          )}
        </p>
      )}
      {children}
    </section>
  );
}

export function EmptyJoinedParticipants({ filtered }: { filtered?: boolean }) {
  const t = useTranslations("participations");
  return (
    <li data-testid={filtered ? undefined : "joined-participants-empty"}>
      <Card size="sm">
        <CardContent>
          {t(filtered ? "joined.noMatches" : "joined.empty")}
        </CardContent>
      </Card>
    </li>
  );
}

type JoinedCard =
  | { participant?: never }
  | {
      participant: Pick<
        Outputs["participations"]["listPartnership"]["participations"][number],
        "displayName" | "email" | "country"
      >;
      titleId: string;
      actions: NonNullable<ComponentProps<typeof ParticipantCard>["actions"]>;
    };

export function JoinedParticipantCard(props: JoinedCard) {
  const t = useTranslations("participations");
  const participant = props.participant;
  const status = t("joined.joined");
  return (
    <ParticipantCard
      name={
        participant ? (
          participant.displayName
        ) : (
          <FieldLineSkeleton className="w-2/3" />
        )
      }
      titleId={participant ? props.titleId : undefined}
      status={
        participant ? (
          <Badge variant="secondary" data-participation-state="joined">
            {status}
          </Badge>
        ) : (
          <BadgeSkeleton variant="secondary" label={status} />
        )
      }
      fields={[
        {
          label: t("report.email"),
          value: participant ? (
            (participant.email ?? t("report.noEmail"))
          ) : (
            <FieldLineSkeleton className="w-32" />
          ),
        },
        {
          label: t("joined.country"),
          value: participant ? (
            <CountryValue
              code={participant.country}
              truncate
              fallback={t("details.notSet")}
            />
          ) : (
            <FieldLineSkeleton className="w-20" />
          ),
        },
      ]}
      actions={
        participant
          ? props.actions
          : [<FieldLineSkeleton key="details" className="w-16" />]
      }
    />
  );
}
