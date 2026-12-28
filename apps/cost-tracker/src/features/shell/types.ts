import type { AppHref } from "@/app/routes";

/** Every destination the shell can offer, in the order it is declared. */
export type DestinationId =
  | "dashboard"
  | "projects"
  | "claim-reviews"
  | "partners"
  | "organization";

/** Key of the shared entity icon registry, so a record keeps its pictogram. */
export type DestinationIcon =
  | "dashboard"
  | "home"
  | "project"
  | "claim"
  | "partner"
  | "organization";

export interface Destination {
  id: DestinationId;
  /** Key inside the `shell` message domain. */
  labelKey: string;
  icon: DestinationIcon;
  href: AppHref;
  /**
   * How the current path selects this destination. `exact` marks a root whose
   * every child is another destination — the Dashboard must not stay active
   * while Projekte is open.
   */
  match: "exact" | "children";
}

/** What the caller may open, decided once on the server. */
export type DestinationAvailability = Record<DestinationId, boolean>;
