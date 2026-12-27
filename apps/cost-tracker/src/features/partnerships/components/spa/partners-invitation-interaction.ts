type InvitationSelection = {
  organizationId: string;
  invitationId: string;
  selectionId: symbol;
};

export type PartnersInvitationInteraction = { revision: number } & (
  | { phase: "idle" }
  | ({ phase: "selected" } & InvitationSelection)
);

type PartnersInvitationEvent =
  | ({ type: "selectInvitation" } & InvitationSelection)
  | { type: "closePanel" }
  | { type: "invitationClosed"; selectionId: symbol }
  | { type: "leaveScope" };

export const partnersInvitationTransitions = [
  { from: "idle", event: "selectInvitation", to: "selected" },
  { from: "selected", event: "selectInvitation", to: "selected" },
  { from: "idle", event: "closePanel", to: "idle" },
  { from: "selected", event: "closePanel", to: "idle" },
  {
    from: "selected",
    event: "invitationClosed",
    to: "idle",
    guard: "currentInvitationSelection",
  },
  { from: "selected", event: "leaveScope", to: "idle" },
] as const satisfies readonly {
  from: PartnersInvitationInteraction["phase"];
  event: PartnersInvitationEvent["type"];
  to: PartnersInvitationInteraction["phase"];
  guard?: "currentInvitationSelection";
}[];

export function evaluatePartnersInvitationInteraction(
  state: PartnersInvitationInteraction,
  event: PartnersInvitationEvent,
):
  | { kind: "transition"; state: PartnersInvitationInteraction }
  | { kind: "refused"; reason: "invalidEvent" | "staleSelection" } {
  const transition = partnersInvitationTransitions.find(
    (row) => row.from === state.phase && row.event === event.type,
  );
  if (!transition) return { kind: "refused", reason: "invalidEvent" };
  if (
    "guard" in transition &&
    (state.phase !== "selected" ||
      event.type !== "invitationClosed" ||
      state.selectionId !== event.selectionId)
  ) {
    return { kind: "refused", reason: "staleSelection" };
  }
  if (transition.to === "idle") {
    return {
      kind: "transition",
      state: { phase: "idle", revision: state.revision + 1 },
    };
  }
  if (event.type !== "selectInvitation") {
    return { kind: "refused", reason: "invalidEvent" };
  }
  const { organizationId, invitationId, selectionId } = event;
  return {
    kind: "transition",
    state: {
      phase: transition.to,
      organizationId,
      invitationId,
      selectionId,
      revision: state.revision,
    },
  };
}
