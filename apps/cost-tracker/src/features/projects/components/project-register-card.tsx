import { flexRender, type Row } from "@tanstack/react-table";

import { projectPath } from "@/app/paths";
import { RegisterCard } from "@/components/register-card";
import type { projectListTableFeatures } from "@/features/projects/components/project-list-results";
import { ProjectRegisterParticipantsLink } from "@/features/projects/components/project-register-participants-link";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import type { ProjectListRow } from "@/features/projects/types";
import { Link } from "@/lib/i18n/routing";
import { viewTransitionType } from "@/lib/view-transitions";

export function ProjectRegisterCard({
  row,
  labels,
}: {
  row: Row<typeof projectListTableFeatures, ProjectListRow>;
  labels: Record<string, string>;
}) {
  const [titleCell, ...cellList] = row.getVisibleCells();
  if (!titleCell) return null;
  const detailCells = cellList.filter(
    ({ column }) => column.id !== "participants" && column.id !== "status",
  );
  const showStatus = cellList.some(({ column }) => column.id === "status");
  const showParticipants = cellList.some(
    ({ column }) => column.id === "participants",
  );

  return (
    <RegisterCard
      data-project-id={row.id}
      title={
        <Link
          className="link-prose"
          data-testid={`project-link-${row.original.id}-card`}
          href={projectPath(row.original.id)}
          transitionTypes={[viewTransitionType.forward]}
        >
          {row.original.name}
        </Link>
      }
      status={
        showStatus ? (
          <ProjectStatusBadge status={row.original.status} compact />
        ) : undefined
      }
      details={detailCells.map((cell) => ({
        id: cell.id,
        label: labels[cell.column.id] ?? "",
        value: flexRender(cell.column.columnDef.cell, cell.getContext()),
        mono: cell.column.id === "startDate" || cell.column.id === "endDate",
      }))}
      footer={
        showParticipants ? (
          <ProjectRegisterParticipantsLink row={row.original} card />
        ) : undefined
      }
    />
  );
}
