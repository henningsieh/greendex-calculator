import type { EUCountryCode } from "@greendex/config/eu-countries";
import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { organizationSwitchKey } from "@/features/organizations/organization-switch";
import type { OrganizationSettingsValues } from "@/features/organizations/types";
import {
  ORGANIZATION_NAME_MAX_LENGTH,
  ORGANIZATION_NAME_MIN_LENGTH,
} from "@/features/organizations/validation-schemas";
import messages from "@/messages/en-GB";

const mocks = vi.hoisted(() => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  notify: vi.fn(),
  refresh: vi.fn(),
  reload: vi.fn(),
  settingsInput: vi.fn(),
}));

vi.mock("@/features/shell/components/notifications", () => ({
  useNotifications: () => ({ show: mocks.notify }),
}));
vi.mock(
  import("@/features/organizations/organization-switch"),
  async (original) => ({
    ...(await original()),
    reloadOrganizationPage: mocks.reload,
  }),
);
vi.mock("@/lib/i18n/routing", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    organizations: {
      getSettings: {
        queryOptions: (options: { input?: unknown }) => {
          mocks.settingsInput(options?.input);
          return {
            queryKey: ["spa-organization-settings"],
            queryFn: async () => mocks.getSettings(),
            initialData: () => mocks.getSettings(),
          };
        },
      },
      updateSettings: {
        mutationOptions: (options: object) => ({
          mutationKey: ["spa-update-organization-settings"],
          mutationFn: (input: unknown) => mocks.updateSettings(input),
          ...options,
        }),
      },
    },
  },
}));

import { OrganizationSettings } from "@/features/organizations/components/spa/organization-settings";

beforeAll(() => {
  HTMLElement.prototype.showPopover = function () {
    this.style.display = "block";
  };
  HTMLElement.prototype.hidePopover = function () {
    this.style.display = "none";
  };
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.getClientRects = () => {
    const rects = [new DOMRect(0, 0, 100, 30)];
    return Object.assign(rects, {
      item: (index: number) => rects[index] ?? null,
    });
  };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

function createSettingsClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
}

function renderSettings(
  client = createSettingsClient(),
  activeOrganizationId = "org-a",
) {
  const view = render(
    <QueryClientProvider client={client}>
      <Suspense fallback={null}>
        <OrganizationSettings
          activeOrganizationId={activeOrganizationId}
          isCurrent={() => true}
        />
      </Suspense>
    </QueryClientProvider>,
  );
  return { client, ...view };
}

function holdOrganizationSwitch(client: QueryClient) {
  const gate = Promise.withResolvers<void>();
  const mutation = client.getMutationCache().build(client, {
    mutationKey: organizationSwitchKey,
    mutationFn: () => gate.promise,
  });
  const done = mutation.execute(undefined);
  return { gate, done };
}

async function selectCountry(
  user: ReturnType<typeof userEvent.setup>,
  code: EUCountryCode,
) {
  await user.click(screen.getByTestId("spa-organization-country"));
  await user.click(await screen.findByTestId(`spa-country-option-${code}`));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSettings.mockReturnValue({
    id: "org-a",
    name: "Original organization",
    country: "DE",
  });
  mocks.updateSettings.mockImplementation(
    async (input: OrganizationSettingsValues & { organizationId: string }) => {
      mocks.getSettings.mockReturnValue({
        id: "org-a",
        name: input.name,
        country: input.country,
      });
      return { success: true, organizationId: input.organizationId };
    },
  );
});

it("saves trimmed settings and refreshes the active Organization", async () => {
  const user = userEvent.setup();
  renderSettings();
  const input = await screen.findByTestId("spa-organization-name");
  const save = screen.getByTestId("spa-save-organization-settings");

  expect(input).toHaveValue("Original organization");
  expect(save).toBeDisabled();
  expect(mocks.settingsInput).toHaveBeenCalledWith({
    organizationId: "org-a",
  });
  await user.clear(input);
  await user.type(input, "  Renamed organization  ");
  await selectCountry(user, "FR");
  await user.click(save);

  await waitFor(() => {
    expect(mocks.updateSettings).toHaveBeenCalledExactlyOnceWith({
      organizationId: "org-a",
      name: "Renamed organization",
      country: "FR",
    });
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(mocks.notify).toHaveBeenCalledOnce();
    expect(input).toHaveValue("Renamed organization");
    expect(save).toBeDisabled();
  });
});

it("keeps edits after a failed save and allows retry", async () => {
  mocks.updateSettings.mockRejectedValueOnce(new Error("network unavailable"));
  const user = userEvent.setup();
  renderSettings();
  const input = await screen.findByTestId("spa-organization-name");
  const save = screen.getByTestId("spa-save-organization-settings");

  await user.clear(input);
  await user.type(input, "Renamed organization");
  await user.click(save);
  await waitFor(() => {
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" }),
    );
    expect(save).toBeEnabled();
  });
  expect(input).toHaveValue("Renamed organization");

  await user.click(save);
  await waitFor(() => {
    expect(mocks.updateSettings).toHaveBeenCalledTimes(2);
    expect(mocks.notify).toHaveBeenCalledTimes(2);
    expect(save).toBeDisabled();
  });
});

it("shows the country flag on the selected value and every option", async () => {
  const user = userEvent.setup();
  renderSettings();
  const trigger = await screen.findByTestId("spa-organization-country");

  expect(trigger.querySelector('[data-country="DE"] svg')).not.toBeNull();

  await user.click(trigger);
  const france = await screen.findByTestId("spa-country-option-FR");
  expect(france.querySelector('[data-country="FR"] svg')).not.toBeNull();
  expect(
    screen
      .getByTestId("spa-country-option-DE")
      .querySelector('[data-country="DE"] svg'),
  ).not.toBeNull();
});

it.each([
  "",
  "a".repeat(ORGANIZATION_NAME_MIN_LENGTH - 1),
  "a".repeat(ORGANIZATION_NAME_MAX_LENGTH + 1),
])("rejects an invalid name at the field without saving (%j)", async (name) => {
  const user = userEvent.setup();
  renderSettings();
  const input = await screen.findByTestId("spa-organization-name");
  await user.clear(input);
  if (name) await user.type(input, name);
  await user.click(screen.getByTestId("spa-save-organization-settings"));

  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(input).toHaveFocus();
  expect(mocks.updateSettings).not.toHaveBeenCalled();
});

it("removes the form when a refresh returns another Organization", async () => {
  const { client } = renderSettings();
  await screen.findByTestId("spa-organization-name");
  mocks.getSettings.mockReturnValue({
    id: "org-b",
    name: "Foreign organization",
    country: "FR",
  });
  await act(async () => {
    await client.invalidateQueries();
  });

  expect(
    await screen.findByTestId("spa-organization-settings-mismatch"),
  ).toHaveAttribute("role", "alert");
  expect(
    screen.queryByTestId("spa-organization-settings"),
  ).not.toBeInTheDocument();
  expect(screen.queryByTestId("spa-organization-name")).not.toBeInTheDocument();
  expect(
    screen.queryByTestId("spa-organization-country"),
  ).not.toBeInTheDocument();
  expect(mocks.updateSettings).not.toHaveBeenCalled();
});

it("shows refreshed settings after remounting while a save is pending", async () => {
  const save = Promise.withResolvers<{
    success: true;
    organizationId: string;
  }>();
  mocks.updateSettings.mockImplementationOnce(() => save.promise);
  const user = userEvent.setup();
  const first = renderSettings();
  const input = await screen.findByTestId("spa-organization-name");
  await user.clear(input);
  await user.type(input, "Saved name");
  await user.click(screen.getByTestId("spa-save-organization-settings"));
  expect(mocks.updateSettings).toHaveBeenCalledOnce();
  first.unmount();

  renderSettings(first.client);
  expect(await screen.findByTestId("spa-organization-name")).toHaveValue(
    "Original organization",
  );

  mocks.getSettings.mockReturnValue({
    id: "org-a",
    name: "Saved name",
    country: "DE",
  });
  save.resolve({ success: true, organizationId: "org-a" });
  await waitFor(() => {
    expect(screen.getByTestId("spa-organization-name")).toHaveValue("Saved name");
    expect(screen.getByTestId("spa-save-organization-settings")).toBeDisabled();
  });
});

it("keeps edits and blocks saving after remounting while a save is pending", async () => {
  const save = Promise.withResolvers<{
    success: true;
    organizationId: string;
  }>();
  mocks.updateSettings.mockImplementationOnce(() => save.promise);
  const user = userEvent.setup();
  const first = renderSettings();
  let input = await screen.findByTestId("spa-organization-name");
  await user.clear(input);
  await user.type(input, "Saved name");
  await selectCountry(user, "FR");
  await user.click(screen.getByTestId("spa-save-organization-settings"));
  first.unmount();

  renderSettings(first.client);
  input = await screen.findByTestId("spa-organization-name");
  expect(input).toHaveValue("Original organization");
  await user.clear(input);
  await user.type(input, "Draft name");
  expect(screen.getByTestId("spa-save-organization-settings")).toBeDisabled();

  mocks.getSettings.mockReturnValue({
    id: "org-a",
    name: "Saved name",
    country: "FR",
  });
  save.resolve({ success: true, organizationId: "org-a" });
  await waitFor(() => {
    expect(input).toHaveValue("Draft name");
    expect(
      screen
        .getByTestId("spa-organization-country")
        .querySelector('[data-country="FR"]'),
    ).not.toBeNull();
    expect(screen.getByTestId("spa-save-organization-settings")).toBeEnabled();
  });
});

it("blocks saving while the Organization switcher is switching", async () => {
  const user = userEvent.setup();
  const { client } = renderSettings();
  const input = await screen.findByTestId("spa-organization-name");
  await user.clear(input);
  await user.type(input, "Renamed organization");
  const save = screen.getByTestId("spa-save-organization-settings");
  const form = screen.getByTestId("spa-organization-settings");
  expect(save).toBeEnabled();

  const { gate, done } = holdOrganizationSwitch(client);
  const failed = expect(done).rejects.toThrow("Switch failed");
  try {
    // The mutation is already pending before React disables the button.
    await act(async () => {
      expect(fireEvent.submit(form)).toBe(false);
    });
    await waitFor(() => expect(save).toBeDisabled());
    await act(async () => {
      expect(fireEvent.submit(form)).toBe(false);
    });
    expect(mocks.updateSettings).not.toHaveBeenCalled();
  } finally {
    await act(async () => {
      gate.reject(new Error("Switch failed"));
      await failed;
    });
  }
  await waitFor(() => expect(save).toBeEnabled());
  await user.click(save);
  await waitFor(() =>
    expect(mocks.updateSettings).toHaveBeenCalledExactlyOnceWith({
      organizationId: "org-a",
      name: "Renamed organization",
      country: "DE",
    }),
  );
});

it("surfaces an Organization mismatch rejection and keeps the edits", async () => {
  mocks.updateSettings.mockRejectedValueOnce(
    new ORPCError("CONFLICT", {
      message: "The active Organization changed.",
      data: { reason: "ORGANIZATION_CHANGED" },
    }),
  );
  const user = userEvent.setup();
  renderSettings();
  const input = await screen.findByTestId("spa-organization-name");
  await user.clear(input);
  await user.type(input, "Renamed organization");
  await user.click(screen.getByTestId("spa-save-organization-settings"));

  await waitFor(() => {
    expect(mocks.notify).toHaveBeenCalledWith({
      type: "error",
      title: messages.apiErrors.ORGANIZATION_CHANGED,
    });
  });
  expect(input).toHaveValue("Renamed organization");
  expect(screen.getByTestId("spa-save-organization-settings")).toBeEnabled();
  expect(mocks.refresh).not.toHaveBeenCalled();
});

it("rejects a conflicting Organization ID in a settings success response", async () => {
  mocks.updateSettings.mockResolvedValueOnce({
    success: true,
    organizationId: "org-b",
  });
  const user = userEvent.setup();
  renderSettings();
  const input = await screen.findByTestId("spa-organization-name");
  await user.clear(input);
  await user.type(input, "Renamed organization");
  await user.click(screen.getByTestId("spa-save-organization-settings"));

  await waitFor(() => {
    expect(mocks.notify).toHaveBeenCalledExactlyOnceWith({
      type: "error",
      title: messages.apiErrors.ORGANIZATION_CHANGED,
    });
  });
  expect(mocks.reload).not.toHaveBeenCalled();
  expect(mocks.refresh).not.toHaveBeenCalled();
  expect(input).toHaveValue("Renamed organization");
});

it("reloads rather than offering to retry a potentially committed legacy settings write", async () => {
  mocks.updateSettings.mockResolvedValueOnce({ success: true });
  const user = userEvent.setup();
  renderSettings();
  const input = await screen.findByTestId("spa-organization-name");
  await user.clear(input);
  await user.type(input, "Renamed organization");
  const submit = screen.getByTestId("spa-save-organization-settings");
  await user.click(submit);

  await waitFor(() => expect(mocks.reload).toHaveBeenCalledOnce());
  expect(mocks.notify).not.toHaveBeenCalled();
  expect(mocks.refresh).not.toHaveBeenCalled();
  expect(submit).toBeDisabled();
  await user.click(submit);
  expect(mocks.updateSettings).toHaveBeenCalledOnce();
});

it.each(["failed", "succeeded", "unmounted"] as const)(
  "defers a settings rejection until a %s switch outcome can be scoped",
  async (outcome) => {
    const save = Promise.withResolvers<never>();
    mocks.updateSettings.mockReturnValueOnce(save.promise);
    const user = userEvent.setup();
    const { client, unmount } = renderSettings();
    const input = await screen.findByTestId("spa-organization-name");
    await user.clear(input);
    await user.type(input, "Pending name");
    await user.click(screen.getByTestId("spa-save-organization-settings"));
    const switching = holdOrganizationSwitch(client);
    const switchRejected = switching.done.catch(() => {});
    await act(async () => save.reject(new Error("Write failed")));
    expect(mocks.notify).not.toHaveBeenCalled();
    if (outcome === "unmounted") unmount();
    await act(async () => {
      if (outcome === "succeeded") switching.gate.resolve();
      else switching.gate.reject(new Error("Switch failed"));
      await switchRejected;
    });
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(mocks.notify).toHaveBeenCalledTimes(outcome === "failed" ? 1 : 0);
    if (outcome === "failed") {
      expect(mocks.notify).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" }),
      );
      expect(input).toHaveValue("Pending name");
    }
  },
);

it.each([true, false])(
  "reconciles a confirmed settings write only if switching fails (switch success: %s)",
  async (switchSucceeded) => {
    const save = Promise.withResolvers<{
      success: true;
      organizationId: string;
    }>();
    mocks.updateSettings.mockReturnValueOnce(save.promise);
    const user = userEvent.setup();
    const { client } = renderSettings();
    const input = await screen.findByTestId("spa-organization-name");
    await user.clear(input);
    await user.type(input, "Pending name");
    await user.click(screen.getByTestId("spa-save-organization-settings"));
    const switching = holdOrganizationSwitch(client);
    const failed = switchSucceeded
      ? undefined
      : expect(switching.done).rejects.toThrow("Switch failed");
    mocks.getSettings.mockReturnValue({
      id: "org-a",
      name: "Pending name",
      country: "DE",
    });
    await act(async () => {
      save.resolve({ success: true, organizationId: "org-a" });
      await save.promise;
    });
    expect(client.getQueryData(["spa-organization-settings"])).toMatchObject({
      name: "Original organization",
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
    await act(async () => {
      if (switchSucceeded) {
        switching.gate.resolve();
        await switching.done;
      } else {
        switching.gate.reject(new Error("Switch failed"));
        await failed;
      }
    });
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(client.getQueryData(["spa-organization-settings"])).toMatchObject({
      name: switchSucceeded ? "Original organization" : "Pending name",
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(switchSucceeded ? 0 : 1);
  },
);
