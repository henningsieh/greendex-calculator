"use client";

import {
  ORGANIZATION_ROLES,
  parseOrganizationRoles,
  type OrganizationRole,
} from "@greendex/auth/permissions";
import { useTranslations } from "@greendex/i18n/client";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@ui-sdk/react/field";
import { CheckIcon } from "lucide-react";
import { useState, type SyntheticEvent } from "react";

import { ROLE_MESSAGE_KEYS } from "@/features/organizations/components/organization-role-labels";
import { membershipActions } from "@/features/organizations/membership-actions";
import {
  isOrganizationSwitchBlocked,
  reloadOrganizationPage,
  useOrganizationSwitchBlocked,
} from "@/features/organizations/organization-switch";
import { staffMembersOptions } from "@/features/organizations/staff-query-options";
import { useConfirmation } from "@/features/shell/components/confirmation-provider";
import { useNotifications } from "@/features/shell/components/notifications";
import { useRouter } from "@/lib/i18n/routing";
import { orpcQuery } from "@/lib/orpc/orpc";
import { useApiErrorText } from "@/lib/orpc/use-api-error-text";

const owner = ORGANIZATION_ROLES.OrganizationOwner;
const actionClass =
  "inline-flex min-h-10 w-fit items-center justify-center rounded-lg px-4 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export function MembershipManagement({
  organizationId,
  membershipId,
  actorRole,
  isCurrent,
  isScopeMounted,
  onComplete,
}: {
  organizationId: string;
  membershipId: string;
  actorRole: string;
  isCurrent: () => boolean;
  isScopeMounted: () => boolean;
  onComplete: (removed: boolean) => void;
}) {
  const t = useTranslations("organizations");
  const queryClient = useQueryClient();
  const router = useRouter();
  const confirm = useConfirmation();
  const notifications = useNotifications();
  const errorText = useApiErrorText();
  const switchBlocked = useOrganizationSwitchBlocked();
  const options = staffMembersOptions(organizationId);
  const { data } = useSuspenseQuery(options);
  const roster = data.members.filter(
    (entry) => entry.organizationId === organizationId,
  );
  const target = roster.find((entry) => entry.id === membershipId);
  const targetRole = target?.role ?? "";
  const actions = membershipActions(actorRole, targetRole);
  const editableTarget = actions.canUpdate ? target : undefined;
  const targetRoles = parseOrganizationRoles(targetRole);
  const lastOwner = isLastOwner(roster, targetRoles);
  const [draft, setDraft] = useState<{
    baseline: string;
    roles: OrganizationRole[];
  }>();
  const roles =
    draft && draft.baseline === targetRole ? draft.roles : targetRoles;
  const [failure, setFailure] = useState("");
  const [refreshFailed, setRefreshFailed] = useState(false);
  const mutationKey = ["membership-write", organizationId] as const;
  const busy = useIsMutating({ mutationKey, exact: true }) > 0;
  const disabled = busy || switchBlocked || refreshFailed;
  const allowRemoval = actions.canRemove && !lastOwner;
  const hasChanges =
    roles.length !== targetRoles.length ||
    roles.some((role) => !targetRoles.includes(role));

  function canPresentResult() {
    return isCurrent() && !isOrganizationSwitchBlocked(queryClient);
  }

  async function complete(
    removed: boolean,
    affectsActor: boolean,
    stillManager: boolean,
  ) {
    if (
      affectsActor &&
      !stillManager &&
      isScopeMounted() &&
      !isOrganizationSwitchBlocked(queryClient)
    ) {
      reloadOrganizationPage();
      return;
    }
    try {
      await queryClient.invalidateQueries(
        {
          queryKey: options.queryKey,
          exact: true,
          refetchType: isOrganizationSwitchBlocked(queryClient)
            ? "none"
            : "active",
        },
        { throwOnError: true },
      );
    } catch {
      if (canPresentResult()) setRefreshFailed(true);
      if (
        affectsActor &&
        isScopeMounted() &&
        !isOrganizationSwitchBlocked(queryClient)
      )
        router.refresh();
      return;
    }
    if (canPresentResult()) {
      notifications.show(t(removed ? "membership.removed" : "membership.saved"));
      onComplete(removed);
    }
    if (
      affectsActor &&
      isScopeMounted() &&
      !isOrganizationSwitchBlocked(queryClient)
    )
      router.refresh();
  }

  function showFailure(error: unknown) {
    if (canPresentResult()) setFailure(errorText(error));
  }

  const save = useMutation(
    orpcQuery.organizations.updateMemberRoles.mutationOptions({
      mutationKey,
      onSuccess: ({ affectsActor }, { roles }) =>
        complete(
          false,
          affectsActor,
          membershipActions(roles.join(","), "").canUpdate,
        ),
      onError: showFailure,
    }),
  );
  const remove = useMutation(
    orpcQuery.organizations.removeMembership.mutationOptions({
      mutationKey,
      onSuccess: ({ affectsActor }) => complete(true, affectsActor, false),
      onError: showFailure,
    }),
  );

  function canSubmit() {
    return (
      !disabled &&
      canPresentResult() &&
      !queryClient.isMutating({ mutationKey, exact: true }) &&
      queryClient
        .getQueryData(options.queryKey)
        ?.members.some(
          (entry) =>
            entry.id === membershipId &&
            entry.organizationId === organizationId &&
            entry.role === targetRole,
        )
    );
  }

  function saveRoles(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actions.canUpdate || !hasChanges || !roles.length || !canSubmit())
      return;
    setFailure("");
    save.mutate({
      organizationId,
      membershipId,
      expectedRoles: targetRoles,
      roles,
    });
  }

  async function requestRemoval(trigger: HTMLElement, email: string) {
    if (!allowRemoval || !canSubmit()) return;
    if (
      (await confirm({
        title: t("confirmations.removeMembership.title"),
        description: t("confirmations.removeMembership.description", { email }),
        confirmText: t("confirmations.removeMembership.execute"),
        intent: "destructive",
        returnFocus: trigger,
      })) &&
      canSubmit()
    ) {
      setFailure("");
      remove.mutate({ organizationId, membershipId });
    }
  }

  return (
    <section
      data-testid="spa-membership-management"
      className="grid gap-4 rounded-xl border border-border bg-card p-4"
    >
      <h2 className="text-lg font-semibold">{t("membership.title")}</h2>
      {editableTarget ? (
        <>
          <div className="min-w-0 wrap-anywhere">
            <p className="font-medium">{editableTarget.name}</p>
            <p
              className="text-sm text-muted-foreground"
              data-testid={`spa-managed-member-email-${editableTarget.id}`}
            >
              {editableTarget.email}
            </p>
          </div>
          <form onSubmit={saveRoles} className="grid gap-4">
            <MembershipRoleChoices
              choices={actions.roleChoices}
              roles={roles}
              disabled={disabled}
              lastOwner={lastOwner}
              setRoles={(roles) => {
                setDraft({ baseline: editableTarget.role, roles });
                setFailure("");
              }}
            />
            <Button
              type="submit"
              data-testid="spa-save-member-roles"
              disabled={disabled || !hasChanges || !roles.length}
              aria-busy={save.isPending}
              className={`${actionClass} bg-primary text-primary-foreground enabled:hover:bg-primary/90`}
            >
              {t(save.isPending ? "team.columns.saving" : "membership.save")}
            </Button>
          </form>
          {allowRemoval && (
            <Button
              type="button"
              aria-haspopup="dialog"
              data-testid="spa-remove-membership"
              disabled={disabled}
              aria-busy={remove.isPending}
              className={`${actionClass} bg-destructive text-destructive-foreground enabled:hover:bg-destructive/90`}
              onClick={(event) =>
                void requestRemoval(event.currentTarget, editableTarget.email)
              }
            >
              {t(
                remove.isPending ? "confirmations.pending" : "membership.remove",
              )}
            </Button>
          )}
        </>
      ) : (
        !busy && (
          <p role="alert" className="text-sm text-destructive">
            {t("membership.unavailable")}
          </p>
        )
      )}
      {(failure || refreshFailed) && (
        <p
          role="alert"
          data-testid="spa-membership-error"
          className="text-sm text-destructive"
        >
          {refreshFailed ? t("membership.refreshFailed") : failure}
        </p>
      )}
    </section>
  );
}

function isLastOwner(
  roster: { role: string }[],
  targetRoles: OrganizationRole[],
) {
  return (
    targetRoles.includes(owner) &&
    roster.filter((entry) => parseOrganizationRoles(entry.role).includes(owner))
      .length === 1
  );
}

function MembershipRoleChoices({
  choices,
  roles,
  disabled,
  lastOwner,
  setRoles,
}: {
  choices: OrganizationRole[];
  roles: OrganizationRole[];
  disabled: boolean;
  lastOwner: boolean;
  setRoles: (roles: OrganizationRole[]) => void;
}) {
  const t = useTranslations("organizations");
  return (
    <FieldSet className="grid gap-1" disabled={disabled}>
      <FieldLegend className="mb-1 text-sm font-medium">
        {t("team.columns.roles")}
      </FieldLegend>
      {choices.map((role) => (
        <Field key={role} className="flex min-h-9 items-center gap-2 text-sm">
          <Checkbox
            data-testid={`spa-member-role-${role}`}
            checked={roles.includes(role)}
            disabled={disabled || (lastOwner && role === owner)}
            onCheckedChange={(checked) =>
              setRoles(
                checked === true
                  ? [...roles, role]
                  : roles.filter((value) => value !== role),
              )
            }
            className="grid size-5 shrink-0 place-items-center rounded-sm border border-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground"
          >
            <CheckboxIndicator>
              <CheckIcon aria-hidden className="size-3.5" />
            </CheckboxIndicator>
          </Checkbox>
          <FieldLabel>{t(ROLE_MESSAGE_KEYS[role])}</FieldLabel>
        </Field>
      ))}
    </FieldSet>
  );
}
