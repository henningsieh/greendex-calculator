import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(() => Promise.resolve(undefined)),
  swallowPrefetchError: vi.fn(),
}));

vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    projectPartnerships: {
      list: {
        queryOptions: () => ({ queryKey: ["partnerships", "list"] }),
      },
    },
  },
}));
vi.mock("@/lib/tanstack-react-query/hydration", () => ({
  getQueryClient: () => ({ query: mocks.query }),
  HydrateClient: ({ children }: { children: React.ReactNode }) => children,
  swallowPrefetchError: mocks.swallowPrefetchError,
}));
vi.mock("@/components/query-data-error-boundary", () => ({
  ProjectDataErrorBoundary: ({ children }: { children: React.ReactNode }) =>
    children,
}));
vi.mock("@/features/partnerships/components/project-partnership-manager", () => ({
  ProjectPartnershipManager: ({ canRemove }: { canRemove: boolean }) => (
    <p data-can-remove={canRemove} data-testid="project-partnership-manager">
      Project Partnership manager
    </p>
  ),
}));

import { ProjectPartnershipSection as RealProjectPartnershipSection } from "@/features/partnerships/components/project-partnership-section";

describe("ProjectPartnershipSection canRemove gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.query.mockImplementation(() => Promise.resolve(undefined));
  });

  it.each([false, true])(
    "prefetches only the partnership list when canRemove is %s",
    async (canRemove) => {
      render(
        await RealProjectPartnershipSection({ canCreate: false, canRemove }),
      );

      expect(mocks.query).toHaveBeenCalledTimes(1);
      expect(mocks.query).toHaveBeenCalledWith({
        queryKey: ["partnerships", "list"],
      });
      expect(screen.getByTestId("project-partnership-manager")).toHaveAttribute(
        "data-can-remove",
        String(canRemove),
      );
    },
  );
});
