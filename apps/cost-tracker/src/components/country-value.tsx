"use client";

import { EU_COUNTRY_CODES } from "@greendex/config/eu-countries";
import { useLocale } from "@greendex/i18n/client";
import { useMemo } from "react";

import { CountryFlag } from "@/components/country-flag";
import { getEUCountryLabel } from "@/components/eu-country-names";

export function CountryValue({
  code,
  place,
  fallback = null,
  truncate = false,
}: {
  code: string | null | undefined;
  place?: string | null;
  fallback?: React.ReactNode;
  truncate?: boolean;
}): React.ReactNode {
  const locale = useLocale();
  const countryCode = EU_COUNTRY_CODES.find((candidate) => candidate === code);
  const euCountryLabel = useMemo(
    () => (countryCode ? getEUCountryLabel(locale, countryCode) : null),
    [countryCode, locale],
  );

  const location = [place?.trim(), euCountryLabel].filter(Boolean).join(", ");
  if (!location) return fallback;

  return (
    <span
      className="inline-flex min-w-0 items-center gap-1.5 align-middle"
      data-country={countryCode}
      data-place={place?.trim() || undefined}
    >
      {countryCode && <CountryFlag code={countryCode} />}
      <span
        className={truncate ? "min-w-0 truncate" : "min-w-0 wrap-anywhere"}
        title={truncate ? location : undefined}
      >
        {location}
      </span>
    </span>
  );
}
