"use client";

import { useTranslations } from "@greendex/i18n/client";
import { useQuery } from "@tanstack/react-query";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { isStaffOrganizationRole } from "@/features/organizations/staff-eligibility";
import { useNotifications } from "@/features/shell/components/notifications";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import { ListButton } from "@/ui-sdk/list-controls";

import { GroupOrganizerInvitations } from "./group-organizer-invitations";
import { OrganizerCandidatesSkeleton } from "./group-organizers-skeleton";
import {
  ConfirmRemovalButton,
  LoadError,
  matches,
  Search,
} from "./panel-controls";
import {
  type Roster,
  useWorkspaceAction,
  workspacePolicy,
} from "./workspace-data";

type Organizer = NonNullable<Roster["organizers"]>[number];

function PersonRow({
  person,
  children,
  testId,
}: {
  person: Organizer;
  children?: ReactNode;
  testId: string;
}) {
  return (
    <li
      data-testid={testId}
      className="flex flex-wrap items-center justify-between gap-2 py-2"
    >
      <div className="min-w-0 flex-[1_1_10rem] wrap-anywhere">
        <p className="font-medium">{person.name}</p>
        <p className="text-xs text-muted-foreground">{person.email}</p>
      </div>
      {children}
    </li>
  );
}

export function Organizers({
  partnershipId,
  organizationId,
  assigned,
  editable,
}: {
  partnershipId: string;
  organizationId: string;
  assigned: Organizer[];
  editable: boolean;
}) {
  const t = useTranslations("participations");
  const action = useWorkspaceAction();
  const notifications = useNotifications();
  const [adding, setAdding] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function assign(userId: string) {
    action.mutate(
      async () => {
        await orpc.projectPartnerships.assignPartnerCoordinator({
          partnershipId,
          userId,
        });
        return t("groupOrganizer.assigned");
      },
      {
        onSuccess: () => {
          setAdding(false);
          trigger.current?.focus();
        },
      },
    );
  }

  return (
    <>
      {assigned.length ? (
        <ul className="divide-y divide-border">
          {assigned.map((person) => (
            <PersonRow
              key={person.userId}
              person={person}
              testId="assigned-organizer"
            >
              {editable && (
                <ConfirmRemovalButton
                  pending={action.isPending}
                  label={t("groupOrganizer.revoke")}
                  title={t("confirmations.revokeOrganizer.title")}
                  confirmText={t("confirmations.revokeOrganizer.execute")}
                  description={t("confirmations.revokeOrganizer.description", {
                    user: person.email,
                  })}
                  onConfirm={() =>
                    action.mutate(
                      async () => {
                        await orpc.projectPartnerships.removePartnerCoordinator({
                          partnershipId,
                          userId: person.userId,
                        });
                        return t("groupOrganizer.revoked");
                      },
                      { onSuccess: () => trigger.current?.focus() },
                    )
                  }
                />
              )}
            </PersonRow>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("groupOrganizer.empty")}
        </p>
      )}
      {editable && (
        <ListButton
          ref={trigger}
          data-testid="add-organizer"
          aria-expanded={adding}
          className="border-border"
          onClick={() => setAdding(!adding)}
        >
          {adding ? <MinusIcon aria-hidden /> : <PlusIcon aria-hidden />}
          {t("groupOrganizer.add")}
        </ListButton>
      )}
      {editable && adding && (
        <Candidates
          assigned={assigned}
          organizationId={organizationId}
          pending={action.isPending}
          assign={assign}
        />
      )}
      <GroupOrganizerInvitations
        partnershipId={partnershipId}
        editable={editable}
        notify={notifications.show}
      />
    </>
  );
}

function Candidates({
  assigned,
  organizationId,
  pending,
  assign,
}: {
  assigned: Organizer[];
  organizationId: string;
  pending: boolean;
  assign: (userId: string) => void;
}) {
  const t = useTranslations("participations");
  const [search, setSearch] = useState("");
  const query = useQuery(
    orpcQuery.organizations.listMembers.queryOptions({
      input: { organizationId },
      ...workspacePolicy,
    }),
  );
  if (query.isLoadingError) return <LoadError query={query} />;
  if (!query.data) return <OrganizerCandidatesSkeleton />;
  const assignedIds = new Set(assigned.map(({ userId }) => userId));
  const available = query.data.members.filter(
    ({ role, userId }) =>
      isStaffOrganizationRole(role) && !assignedIds.has(userId),
  );
  const refreshError = query.isRefetchError && <LoadError query={query} />;
  if (!available.length)
    return (
      <>
        <p className="text-sm text-muted-foreground">
          {t("groupOrganizer.noneAvailable")}
        </p>
        {refreshError}
      </>
    );
  const results = available.filter(({ name, email, userId }) =>
    matches(search, name, email, userId),
  );
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <Search label={t("page.searchBy")} value={search} onChange={setSearch} />
      {!results.length && <p>{t("joined.noMatches")}</p>}
      <ul className="divide-y divide-border">
        {results.map((person) => (
          <PersonRow
            key={person.userId}
            person={person}
            testId="organizer-candidate"
          >
            <ListButton
              className="border-border"
              disabled={pending}
              onClick={() => assign(person.userId)}
            >
              {t("groupOrganizer.assign")}
            </ListButton>
          </PersonRow>
        ))}
      </ul>
      {refreshError}
    </div>
  );
}
