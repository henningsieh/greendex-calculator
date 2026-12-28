import type {
  Destination,
  DestinationAvailability,
  DestinationId,
} from "@/features/shell/types";

/**
 * The shell's destinations, in the order the icon column renders them.
 *
 * One entry per destination: adding a destination means adding a row here and a
 * gate in `resolveDestinationAvailability`. Labels come from the `shell` message
 * domain; icons from the shared entity registry, so a Project always carries the
 * same pictogram as in the pages being replaced.
 */
export const DESTINATION_IDS = [
  "dashboard",
  "projects",
  "claim-reviews",
  "partners",
  "organization",
] as const satisfies readonly DestinationId[];

export const destinations: readonly Destination[] = [
  {
    id: "dashboard",
    labelKey: "nav.dashboard",
    icon: "dashboard",
    href: "/app",
    match: "exact",
  },
  {
    id: "projects",
    labelKey: "nav.projects",
    icon: "project",
    href: "/app/projects",
    match: "children",
  },
  {
    id: "claim-reviews",
    labelKey: "nav.claimReviews",
    icon: "claim",
    href: "/app/claim-reviews",
    match: "children",
  },
  {
    id: "partners",
    labelKey: "nav.partnerOrganizations",
    icon: "partner",
    href: "/app/partners",
    match: "children",
  },
  {
    id: "organization",
    labelKey: "nav.organization",
    icon: "organization",
    href: "/app/organization",
    match: "children",
  },
];

export function resolveDestinations(
  availability: DestinationAvailability,
): Destination[] {
  return destinations.filter((destination) => availability[destination.id]);
}

/** Longest matching destination, so a nested record keeps its destination active. */
export function activeDestination(
  pathname: string,
  entries: readonly Destination[],
): Destination | undefined {
  return entries.reduce<Destination | undefined>((match, entry) => {
    const matches =
      pathname === entry.href ||
      (entry.match === "children" && pathname.startsWith(`${entry.href}/`));
    if (!matches) return match;
    return !match || entry.href.length > match.href.length ? entry : match;
  }, undefined);
}
