import { expect, it } from "vitest";

import {
  participantRegistrationLinkPath,
  participationPath,
  partnershipClaimPath,
  partnershipClaimReviewPath,
  partnershipParticipationsPath,
  partnershipPath,
  projectParticipantsPath,
  projectPath,
  setupLinkPath,
  shareableEntryUrl,
} from "@/app/paths";

it("builds the Project paths", () => {
  expect(projectPath("project-1")).toBe("/projects/project-1");
  expect(projectParticipantsPath("project-1")).toBe(
    "/projects/project-1/participants",
  );
});

it("builds the Partnership paths", () => {
  expect(partnershipPath("partnership-1")).toBe("/partnerships/partnership-1");
  expect(partnershipParticipationsPath("partnership-1")).toBe(
    "/partnerships/partnership-1/participations",
  );
  expect(participationPath("partnership-1", "participation-1")).toBe(
    "/partnerships/partnership-1/participations/participation-1",
  );
  expect(partnershipClaimPath("partnership-1")).toBe(
    "/partnerships/partnership-1/claim",
  );
  expect(partnershipClaimReviewPath("partnership-1")).toBe(
    "/partnerships/partnership-1/claim/review",
  );
});

it("encodes every id segment", () => {
  expect(projectPath("a/b?c#d")).toBe("/projects/a%2Fb%3Fc%23d");
  expect(participationPath("p/1", "q 2")).toBe(
    "/partnerships/p%2F1/participations/q%202",
  );
});

it.each([
  ["/setup-links", setupLinkPath],
  ["/participant-links", participantRegistrationLinkPath],
])("builds a shareable entry at %s", (prefix, entryPath) => {
  const origin = "https://public.example.test:8443";
  const id = "part/ner +%2F?#";
  const secret = "s/e cret+%2F&x=1#";
  const path = entryPath(id);
  expect(path).toBe(`${prefix}/part%2Fner%20%2B%252F%3F%23`);

  const url = new URL(shareableEntryUrl(path, secret, `${origin}/`));
  expect(url.origin).toBe(origin);
  expect(url.pathname).toBe(path);
  expect([...url.searchParams]).toEqual([["secret", secret]]);
  expect(url.hash).toBe("");
});
