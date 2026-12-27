import { describe, expect, it } from "vitest";

import {
  evaluatePartnersInvitationInteraction,
  type PartnersInvitationInteraction,
} from "./partners-invitation-interaction";

const idle = {
  phase: "idle",
  revision: 0,
} satisfies PartnersInvitationInteraction;
const selectionId = Symbol();
const select = {
  type: "selectInvitation",
  organizationId: "host",
  invitationId: "first",
  selectionId,
} as const;
const selected = {
  phase: "selected",
  organizationId: "host",
  invitationId: "first",
  revision: 0,
  selectionId,
} satisfies PartnersInvitationInteraction;

const completed = { type: "invitationClosed", selectionId } as const;

describe("Partners invitation interaction", () => {
  it("selects an invitation with a fresh identity", () => {
    expect(evaluatePartnersInvitationInteraction(idle, select)).toEqual({
      kind: "transition",
      state: selected,
    });
  });

  it.each(["second", "first"])(
    "replaces the selection with %s and refuses the previous completion",
    (invitationId) => {
      const nextSelectionId = Symbol();
      const result = evaluatePartnersInvitationInteraction(selected, {
        ...select,
        invitationId,
        selectionId: nextSelectionId,
      });
      expect(result).toEqual({
        kind: "transition",
        state: { ...selected, invitationId, selectionId: nextSelectionId },
      });
      if (result.kind !== "transition") throw new Error("Replacement refused");
      expect(
        evaluatePartnersInvitationInteraction(result.state, completed),
      ).toEqual({
        kind: "refused",
        reason: "staleSelection",
      });
    },
  );

  it.each([{ type: "closePanel" }, completed, { type: "leaveScope" }] as const)(
    "clears the selection on $type",
    (event) => {
      expect(evaluatePartnersInvitationInteraction(selected, event)).toEqual({
        kind: "transition",
        state: { phase: "idle", revision: 1 },
      });
    },
  );

  it("advances the presentation revision on a generic panel close", () => {
    expect(
      evaluatePartnersInvitationInteraction(idle, { type: "closePanel" }),
    ).toEqual({
      kind: "transition",
      state: { phase: "idle", revision: 1 },
    });
  });

  it("refuses an invitation completion without a selection", () => {
    expect(evaluatePartnersInvitationInteraction(idle, completed)).toEqual({
      kind: "refused",
      reason: "invalidEvent",
    });
  });
});
