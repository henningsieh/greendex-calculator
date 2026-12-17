"use client";

import { useTranslations } from "@greendex/i18n/client";

type Destination = "claims" | "partners";

function useDestinationLabel(destination: Destination) {
  const t = useTranslations("shell");
  return t(
    destination === "claims" ? "nav.claimReviews" : "nav.partnerOrganizations",
  );
}

export function WorkspacePlaceholderContext({
  destination,
}: {
  destination: Destination;
}) {
  const label = useDestinationLabel(destination);
  return (
    <div
      data-shell-region="context"
      className="hidden w-72 shrink-0 flex-col border-r border-border bg-card xl:flex"
    >
      <h2 className="min-h-14 p-4 text-sm font-semibold">{label}</h2>
    </div>
  );
}

export function WorkspacePlaceholderPanel({
  destination,
}: {
  destination: Destination;
}) {
  const label = useDestinationLabel(destination);
  return (
    <p
      data-testid={`workspace-placeholder-${destination}`}
      className="text-sm text-muted-foreground"
    >
      {label}
    </p>
  );
}
