import type { EUCountryCode } from "@greendex/config/eu-countries";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import type { OrganizationSettingsValues } from "@/features/organizations/types";

const mocks = vi.hoisted(() => ({
  updateSettings: vi.fn(),
  getSettings: vi.fn(),
  toastAdd: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/components/ui/toast", () => ({
  toast: { add: mocks.toastAdd },
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    organizations: {
      updateSettings: {
        mutationOptions: (options: object) => ({
          mutationKey: ["update-organization-settings"],
          mutationFn: mocks.updateSettings,
          ...options,
        }),
      },
      getSettings: {
        queryOptions: () => ({
          queryKey: ["organization-settings"],
          queryFn: async () => mocks.getSettings(),
          initialData: () => mocks.getSettings(),
        }),
      },
    },
  },
}));

import { OrganizationSettings } from "@/features/organizations/components/organization-settings";

function settingsForm(activeOrganizationId = "org-id") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Suspense fallback={null}>
        <OrganizationSettings activeOrganizationId={activeOrganizationId} />
      </Suspense>
    </QueryClientProvider>,
  );
}

function nameInput() {
  return screen.getByTestId("organization-name");
}

function saveButton() {
  return screen.getByTestId("save-organization-settings");
}

function countryOption(code: EUCountryCode) {
  return screen.findByTestId(`country-option-${code}`);
}

async function selectCountry(
  user: ReturnType<typeof userEvent.setup>,
  code: EUCountryCode,
) {
  await user.click(screen.getByTestId("organization-country"));
  await user.click(await countryOption(code));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
  let stored: OrganizationSettingsValues = {
    name: "Original organization",
    country: "DE",
  };
  mocks.getSettings.mockImplementation(() => ({ id: "org-id", ...stored }));
  mocks.updateSettings.mockImplementation(
    async ({
      organizationId,
      name,
      country,
    }: OrganizationSettingsValues & { organizationId: string }) => {
      expect(organizationId).toBe("org-id");
      stored = { name, country };
      return { success: true, organizationId };
    },
  );
});

describe("Organization settings", () => {
  const cases: { scenario: string; name: string; country: EUCountryCode }[] = [
    { scenario: "name only", name: "Renamed organization", country: "DE" },
    { scenario: "country only", name: "Original organization", country: "FR" },
    { scenario: "both", name: "Renamed organization", country: "FR" },
  ];

  it.each(cases)(
    "saves $scenario and loads the saved values on remount",
    async ({ name, country }) => {
      const user = userEvent.setup({ delay: null });
      const view = settingsForm();
      expect(await screen.findByTestId("organization-name")).toHaveValue(
        "Original organization",
      );
      expect(saveButton()).toBeDisabled();

      if (name !== "Original organization") {
        await user.clear(nameInput());
        await user.type(nameInput(), `  ${name}  `);
      }
      if (country !== "DE") await selectCountry(user, country);
      expect(saveButton()).toBeEnabled();
      await user.click(saveButton());

      await waitFor(() => {
        expect(nameInput()).toHaveValue(name);
        expect(nameInput()).toBeEnabled();
        expect(saveButton()).toBeDisabled();
      });
      expect(mocks.refresh).toHaveBeenCalledOnce();
      view.unmount();

      settingsForm();
      expect(await screen.findByTestId("organization-name")).toHaveValue(name);
      await user.click(screen.getByTestId("organization-country"));
      expect(await countryOption(country)).toHaveAttribute(
        "aria-selected",
        "true",
      );
    },
  );

  it("keeps both edits after a failed save and allows retry", async () => {
    mocks.updateSettings.mockRejectedValueOnce(new Error("network unavailable"));
    const user = userEvent.setup({ delay: null });
    const view = settingsForm();
    await user.clear(await screen.findByTestId("organization-name"));
    await user.type(nameInput(), "Renamed organization");
    await selectCountry(user, "FR");
    await user.click(saveButton());
    await waitFor(() => {
      expect(mocks.toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "error",
          description: expect.any(Object),
        }),
      );
      expect(saveButton()).toBeEnabled();
    });
    expect(nameInput()).toHaveValue("Renamed organization");
    await user.click(screen.getByTestId("organization-country"));
    expect(await countryOption("FR")).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Escape}");
    await user.click(saveButton());
    await waitFor(() => {
      expect(nameInput()).toBeEnabled();
      expect(saveButton()).toBeDisabled();
    });
    view.unmount();
    settingsForm();
    expect(await screen.findByTestId("organization-name")).toHaveValue(
      "Renamed organization",
    );
    await user.click(screen.getByTestId("organization-country"));
    expect(await countryOption("FR")).toHaveAttribute("aria-selected", "true");
  });

  it.each(["", "a", "a".repeat(101)])(
    "points a name length error to the field without saving (%j)",
    async (name) => {
      const user = userEvent.setup({ delay: null });
      settingsForm();
      await user.clear(await screen.findByTestId("organization-name"));
      if (name) await user.type(nameInput(), name);
      await user.click(saveButton());
      expect(nameInput()).toHaveAttribute("aria-invalid", "true");
      expect(document.activeElement).toBe(nameInput());
      expect(mocks.updateSettings).not.toHaveBeenCalled();
    },
  );

  it("does not submit when trimming leaves the saved values unchanged", async () => {
    const user = userEvent.setup({ delay: null });
    settingsForm();
    await user.type(await screen.findByTestId("organization-name"), " ");
    await user.click(saveButton());
    expect(mocks.updateSettings).not.toHaveBeenCalled();
    expect(nameInput()).toHaveValue("Original organization ");
  });

  it("disables both fields and save while the request is pending", async () => {
    mocks.updateSettings.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup({ delay: null });
    settingsForm();
    await user.type(await screen.findByTestId("organization-name"), " updated");
    await user.click(saveButton());
    await waitFor(() => expect(nameInput()).toBeDisabled());
    expect(screen.getByTestId("organization-country")).toBeDisabled();
    expect(saveButton()).toBeDisabled();
    await user.click(saveButton());
    expect(mocks.updateSettings).toHaveBeenCalledOnce();
  });

  it("disables editing and saving when fetched settings belong to another Organization", async () => {
    mocks.getSettings.mockReturnValue({
      id: "other-org",
      name: "Foreign organization",
      country: "FR",
    });
    settingsForm();

    expect(
      await screen.findByTestId("organization-settings-mismatch"),
    ).toHaveAttribute("role", "alert");
    expect(nameInput()).toBeDisabled();
    expect(screen.getByTestId("organization-country")).toBeDisabled();
    expect(saveButton()).toBeDisabled();
  });
});
