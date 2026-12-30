import { claimStatusEnum } from "@greendex/database/schema";
import { describe, expect, it } from "vitest";

import {
  evaluateProjectTransition,
  projectLifecycleCapabilities,
  projectStatus,
} from "./project-lifecycle";

describe("Project lifecycle", () => {
  it.each([
    { archived: false, statuses: [], status: "ready" },
    { archived: false, statuses: [null], status: "open" },
    { archived: true, statuses: [], status: "archived" },
    { archived: true, statuses: [null], status: "archived" },
  ])(
    "restricts $status actions to granted permissions (Claims: $statuses)",
    ({ archived, statuses, status }) => {
      for (const canArchive of [false, true]) {
        for (const canReopen of [false, true]) {
          expect(
            projectLifecycleCapabilities({
              archived,
              statuses,
              canArchive,
              canReopen,
            }),
          ).toEqual({
            status,
            canArchive: status === "ready" && canArchive,
            canReopen: archived && canReopen,
          });
        }
      }
    },
  );

  it.each([false, true])(
    "derives list status for up to two Claims (archived: %s)",
    (archived) => {
      const claimStatuses = [...claimStatusEnum.enumValues, null, undefined];
      const statusLists = [
        [],
        ...claimStatuses.flatMap((first) => [
          [first],
          ...claimStatuses.map((second) => [first, second]),
        ]),
      ];

      for (const statuses of statusLists) {
        const settledCount = statuses.filter(
          (status) => status === "paid" || status === "rejected",
        ).length;
        const activeStatus = settledCount === statuses.length ? "ready" : "open";

        const claims = statuses.map(String).join(", ");
        expect(projectStatus(archived, statuses), `Claims: [${claims}]`).toBe(
          archived ? "archived" : activeStatus,
        );
      }
    },
  );

  const factValues = [undefined, false, true];
  it.each(
    factValues.flatMap((settled) =>
      factValues.map((reason) => ({ settled, reason })),
    ),
  )(
    "checks state before action-specific facts (settled: $settled, reason: $reason)",
    ({ settled, reason }) => {
      const facts = {
        ...(settled === undefined ? {} : { settled }),
        ...(reason === undefined ? {} : { reason }),
      };

      expect(evaluateProjectTransition("archived", "archive", facts)).toEqual({
        kind: "refused",
        reason: "invalidState",
      });
      expect(evaluateProjectTransition("active", "reopen", facts)).toEqual({
        kind: "refused",
        reason: "invalidState",
      });
      expect(evaluateProjectTransition("active", "archive", facts)).toEqual(
        settled
          ? { kind: "transition", state: "archived" }
          : { kind: "refused", reason: "settled" },
      );
      expect(evaluateProjectTransition("archived", "reopen", facts)).toEqual(
        reason
          ? { kind: "transition", state: "active" }
          : { kind: "refused", reason: "reason" },
      );
    },
  );
});
