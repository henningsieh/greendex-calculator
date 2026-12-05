import { useTranslations } from "@greendex/i18n/client";
import { type ReactNode, useId } from "react";

import {
  Field,
  FieldContent,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function hasJoinedParticipantFilters(count: number | undefined) {
  return count !== undefined && count > 6;
}

export function JoinedParticipantFilters({
  search = "",
  agreement = "all",
  onSearchChange,
  onAgreementChange,
  children,
}: {
  search?: string;
  agreement?: string;
  onSearchChange?: (value: string) => void;
  onAgreementChange?: (value: string) => void;
  children?: ReactNode;
}) {
  const t = useTranslations("participations");
  const searchId = useId();
  const agreementId = useId();
  return (
    <FieldGroup
      data-testid="joined-participant-filters"
      aria-hidden={!onSearchChange || undefined}
      className="flex-row flex-wrap gap-3"
    >
      <Field className="w-auto max-w-full" data-disabled={!onSearchChange}>
        <FieldContent>
          <FieldLabel htmlFor={searchId}>{t("joined.search")}</FieldLabel>
          <Input
            id={searchId}
            data-testid="joined-participant-search"
            value={search}
            disabled={!onSearchChange}
            onChange={(event) => onSearchChange?.(event.target.value)}
          />
        </FieldContent>
      </Field>
      <Field className="w-auto max-w-full" data-disabled={!onAgreementChange}>
        <FieldContent>
          <FieldLabel htmlFor={agreementId}>{t("joined.agreement")}</FieldLabel>
          <select
            id={agreementId}
            data-testid="joined-participant-agreement"
            className="h-10 rounded-md border bg-background px-3"
            value={agreement}
            disabled={!onAgreementChange}
            onChange={(event) => onAgreementChange?.(event.target.value)}
          >
            {(
              [
                "all",
                "current",
                "outdated",
                "missing",
                "unavailable",
                "unknown",
              ] as const
            ).map((status) => (
              <option key={status} value={status}>
                {t(`joined.agreementStatus.${status}`)}
              </option>
            ))}
          </select>
        </FieldContent>
      </Field>
      {children}
    </FieldGroup>
  );
}
