import { describe, expect, it } from "vitest";

import {
  evaluatePartnersInvitationInteraction,
  type PartnersInvitationInteraction,
} from "./partners-invitation-interaction";

const idle = {
  phase: "idle",
  revision: 7,
} satisfies PartnersInvitationInteraction;
const selection = {
  organizationId: "host",
  invitationId: "first",
  selectionId: Symbol("invitation"),
};
const selected = {
  phase: "selected",
  revision: 7,
  ...selection,
} satisfies PartnersInvitationInteraction;

const completed = {
  type: "invitationClosed",
  selectionId: selection.selectionId,
} as const;
const cleared = { kind: "transition", state: { phase: "idle", revision: 8 } };

describe("Partners invitation interaction", () => {
  it("selects an invitation without resetting the presentation revision", () => {
    expect(
      evaluatePartnersInvitationInteraction(idle, {
        type: "selectInvitation",
        ...selection,
      }),
    ).toStrictEqual({
      kind: "transition",
      state: selected,
    });
  });

  it.each([
    {
      change: "another invitation",
      organizationId: "host",
      invitationId: "second",
    },
    {
      change: "the same invitation",
      organizationId: "host",
      invitationId: "first",
    },
    {
      change: "another Organization",
      organizationId: "next-host",
      invitationId: "first",
    },
  ])(
    "accepts only the current completion after selecting $change",
    ({ organizationId, invitationId }) => {
      const nextSelection = {
        organizationId,
        invitationId,
        selectionId: Symbol("invitation"),
      };
      const result = evaluatePartnersInvitationInteraction(selected, {
        type: "selectInvitation",
        ...nextSelection,
      });
      expect(result).toStrictEqual({
        kind: "transition",
        state: { phase: "selected", revision: 7, ...nextSelection },
      });
      if (result.kind !== "transition") throw new Error("Replacement refused");
      expect(
        evaluatePartnersInvitationInteraction(result.state, completed),
      ).toStrictEqual({
        kind: "refused",
        reason: "staleSelection",
      });
      expect(
        evaluatePartnersInvitationInteraction(result.state, {
          type: "invitationClosed",
          selectionId: nextSelection.selectionId,
        }),
      ).toStrictEqual(cleared);
    },
  );

  it.each([{ type: "closePanel" }, completed, { type: "leaveScope" }] as const)(
    "clears the selection and advances the revision on $type",
    (event) => {
      const result = evaluatePartnersInvitationInteraction(selected, event);
      expect(result).toStrictEqual(cleared);
      if (result.kind !== "transition") throw new Error("Cleanup refused");
      expect(
        evaluatePartnersInvitationInteraction(result.state, completed),
      ).toStrictEqual({
        kind: "refused",
        reason: "invalidEvent",
      });
    },
  );

  it("advances the presentation revision on a generic panel close", () => {
    expect(
      evaluatePartnersInvitationInteraction(idle, { type: "closePanel" }),
    ).toStrictEqual(cleared);
  });

  it.each([completed, { type: "leaveScope" }] as const)(
    "refuses $type while idle",
    (event) => {
      expect(evaluatePartnersInvitationInteraction(idle, event)).toStrictEqual({
        kind: "refused",
        reason: "invalidEvent",
      });
    },
  );
});
