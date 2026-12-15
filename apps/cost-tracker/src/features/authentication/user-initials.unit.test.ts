import { expect, it } from "vitest";

import { userInitials } from "@/features/authentication/user-initials";

it.each([
  ["  ada  lovelace byron ", "AL"],
  ["𠮷田 太郎", "𠮷太"],
  ["  ", "?"],
])("renders initials for %j", (name, expected) => {
  expect(userInitials(name)).toBe(expected);
});
