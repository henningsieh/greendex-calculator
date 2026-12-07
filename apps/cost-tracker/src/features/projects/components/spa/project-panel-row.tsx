import { EntityIcon } from "@/components/entity-icon";
import type { EntityKind } from "@/components/entity-icon";

/** One relation of the selected record, rendered inside the side panel. */
export function ProjectPanelRow({
  entity,
  label,
  value,
}: {
  entity: EntityKind;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
        <EntityIcon entity={entity} className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
        {label}
      </span>
      <span className="shrink-0 text-sm text-foreground">{value}</span>
    </div>
  );
}
