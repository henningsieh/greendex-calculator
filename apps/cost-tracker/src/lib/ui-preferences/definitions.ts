export const preferenceOptions = {
  path: "/",
  sameSite: "Lax",
  secureOnHttps: true,
  maxAge: 60 * 60 * 24 * 7,
} as const;

export type Preference<T> = {
  name: string;
  defaultValue: T;
  parse: (value: string | undefined) => T;
  serialize: (value: T) => string;
};

export const sidebarPreference: Preference<boolean> = {
  name: "sidebar_state",
  defaultValue: true,
  parse: (value) => value !== "false",
  serialize: String,
};

export const projectVisibilityColumns = [
  "location",
  "country",
  "startDate",
  "endDate",
  "settlement",
  "participants",
] as const;
export type ProjectVisibility = Partial<
  Record<(typeof projectVisibilityColumns)[number], false>
>;

export function projectVisibilityPreference(
  accountKey: string,
): Preference<ProjectVisibility> {
  return {
    name: `project_columns_${accountKey}`,
    defaultValue: {},
    parse(value) {
      if (!value || value.length > 256) return {};
      try {
        const parsed: unknown = JSON.parse(value);
        if (
          !Array.isArray(parsed) ||
          parsed[0] !== 1 ||
          !Array.isArray(parsed[1])
        )
          return {};
        if (
          parsed.length !== 2 ||
          parsed[1].some(
            (id: unknown) =>
              !projectVisibilityColumns.some((supported) => supported === id),
          )
        )
          return {};
        return Object.fromEntries(parsed[1].map((id: string) => [id, false]));
      } catch {
        return {};
      }
    },
    serialize(value) {
      return JSON.stringify([
        1,
        projectVisibilityColumns.filter((id) => value[id] === false),
      ]);
    },
  };
}

/**
 * The shell's side panel: open state, width and whether it took the full width.
 *
 * A presentation preference, not URL state: it describes the User's workspace,
 * not the address of a record.
 */
export const SHELL_PANEL_MIN_WIDTH = 320;
export const SHELL_PANEL_MAX_WIDTH = 720;
export const SHELL_PANEL_DEFAULT_WIDTH = 420;

export interface ShellPanelState {
  open: boolean;
  width: number;
  expanded: boolean;
}

function clampPanelWidth(value: number): number {
  if (!Number.isFinite(value)) return SHELL_PANEL_DEFAULT_WIDTH;
  return Math.min(
    SHELL_PANEL_MAX_WIDTH,
    Math.max(SHELL_PANEL_MIN_WIDTH, Math.round(value)),
  );
}

export type WorkspaceDestination =
  | "projects"
  | "claim-reviews"
  | "partners"
  | "organization";

export function isWorkspaceDestination(
  value: unknown,
): value is WorkspaceDestination {
  return (
    value === "projects" ||
    value === "claim-reviews" ||
    value === "partners" ||
    value === "organization"
  );
}

export function shellPanelPreference(
  destination: WorkspaceDestination,
): Preference<ShellPanelState> {
  return {
    name:
      destination === "projects" ? "shell_panel" : `shell_panel_${destination}`,
    defaultValue: {
      open: false,
      width: SHELL_PANEL_DEFAULT_WIDTH,
      expanded: false,
    },
    parse(value) {
      if (!value)
        return { open: false, width: SHELL_PANEL_DEFAULT_WIDTH, expanded: false };
      const [open, width, expanded, version] = value.split(":");
      if (version !== "1")
        return { open: false, width: SHELL_PANEL_DEFAULT_WIDTH, expanded: false };
      return {
        open: open === "1",
        width: clampPanelWidth(Number(width)),
        expanded: expanded === "1",
      };
    },
    serialize(value) {
      return `${value.open ? "1" : "0"}:${clampPanelWidth(value.width)}:${value.expanded ? "1" : "0"}:1`;
    },
  };
}

/** Selection belongs to the workspace kind, never an individual record. */
export function panelSelectionPreference(
  scope: "project" | "settings",
): Preference<string | undefined> {
  return {
    name: `panel_selection_${scope}`,
    defaultValue: undefined,
    parse: (value) =>
      value && /^[a-z][a-z0-9-]{0,63}$/.test(value) ? value : undefined,
    serialize: (value) => value ?? "",
  };
}
