import { NextIntlClientProvider } from "@greendex/i18n/client";
import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { renderWithMessages } from "@/__tests__/render-with-messages";
import { NewProjectButton } from "@/features/projects/components/spa/project-creation";
import { ProjectCreationPanel } from "@/features/projects/components/spa/project-creation-panel";
import { SpaNotifications } from "@/features/shell/components/notifications";
import { ShellWorkArea } from "@/features/shell/components/spa/shell-work-area";
import {
  readBrowserPreference,
  writePreference,
} from "@/lib/ui-preferences/browser";
import {
  panelSelectionPreference,
  shellPanelPreference,
} from "@/lib/ui-preferences/definitions";
import messages from "@/messages/en-GB";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));
const closed = { open: false, expanded: false, width: 420 };

vi.mock("@/lib/i18n/routing", () => ({ useRouter: () => mocks }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  useSelectedLayoutSegment: () => "projects",
  useParams: () => ({}),
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpcQuery: {
    projects: {
      create: {
        mutationOptions: (options: object) => ({
          ...options,
          mutationFn: mocks.create,
        }),
      },
      listHosted: { key: () => ["list-hosted"] },
      scopes: { key: () => ["scopes"] },
    },
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.create.mockResolvedValue({ id: "created-project" });
  window.history.replaceState(null, "", "/en-GB/app/projects?panel=new");
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
  for (const { name } of [
    shellPanelPreference("projects"),
    panelSelectionPreference("project"),
  ]) {
    document.cookie = `${name}=; Path=/; Max-Age=0`;
  }
});

function workspace(
  client: QueryClient,
  canCreateProject = true,
  activeOrganizationId = "form-organization",
) {
  return (
    <QueryClientProvider client={client}>
      <NuqsTestingAdapter>
        <SpaNotifications>
          <ShellWorkArea
            workspaceTitle="Fixture"
            canCreateProject={canCreateProject}
            activeOrganizationId={activeOrganizationId}
            panelStates={{
              projects: closed,
              "claim-reviews": closed,
              partners: closed,
              organization: closed,
            }}
            availability={{
              projects: true,
              "claim-reviews": false,
              partners: false,
              organization: false,
            }}
            panel={<ProjectCreationPanel>{null}</ProjectCreationPanel>}
            context={null}
          >
            <NewProjectButton source="header" />
          </ShellWorkArea>
        </SpaNotifications>
      </NuqsTestingAdapter>
    </QueryClientProvider>
  );
}

async function fillProjectDetails() {
  const user = userEvent.setup();
  const client = new QueryClient();
  const { rerender } = renderWithMessages(workspace(client));
  fireEvent.change(screen.getByTestId("spa-project-create-name"), {
    target: { value: "Workshop" },
  });
  fireEvent.change(screen.getByTestId("spa-project-create-location"), {
    target: { value: "Berlin" },
  });
  await user.click(screen.getByRole("combobox"));
  await user.click(await screen.findByTestId("spa-country-option-DE"));
  return {
    client,
    user,
    renderHistoryEntry: (organizationId?: string) =>
      rerender(workspace(client, true, organizationId)),
    start: screen.getByTestId<HTMLInputElement>("spa-project-create-start"),
    end: screen.getByTestId<HTMLInputElement>("spa-project-create-end"),
    submit: screen.getByTestId("spa-create-project"),
  };
}

it("serves a non-submittable creation deep link before hydration", () => {
  // Without popover support, UI SDK portals the toast region in jsdom.
  const prototype = HTMLElement.prototype;
  const popover = Object.getOwnPropertyDescriptor(prototype, "showPopover");
  Object.defineProperty(prototype, "showPopover", {
    configurable: true,
    value: vi.fn(),
  });
  let html: string;
  try {
    html = renderToString(
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {workspace(new QueryClient())}
      </NextIntlClientProvider>,
    );
  } finally {
    if (popover) Object.defineProperty(prototype, "showPopover", popover);
    else Reflect.deleteProperty(prototype, "showPopover");
  }
  const container = document.createElement("div");
  container.innerHTML = html;
  const form = container.querySelector("form#spa-create-project-form");
  expect(form).not.toBeNull();
  for (const id of ["name", "location", "country", "start", "end", "welcome"]) {
    expect(
      form?.querySelector(`[data-testid="spa-project-create-${id}"]`),
    ).toBeDisabled();
  }
  expect(
    form?.querySelector('[data-testid="spa-create-project"]'),
  ).toBeDisabled();
  expect(form).toHaveAttribute("method", "post");
});

it("does not offer or force creation from a deep link without create access", () => {
  renderWithMessages(workspace(new QueryClient(), false));

  expect(screen.queryByTestId("spa-new-project")).not.toBeInTheDocument();
  expect(screen.queryByTestId("spa-create-project-form")).not.toBeInTheDocument();
});

async function typeDate(
  user: ReturnType<typeof userEvent.setup>,
  input: HTMLInputElement,
  text: string,
) {
  await user.clear(input);
  await user.type(input, text);
  await user.tab();
}

it.each(["end first", "start first", "previously valid end"] as const)(
  "shows an inline date-order error with %s",
  async (order) => {
    const { user, start, end, submit } = await fillProjectDetails();
    if (order === "end first") {
      await typeDate(user, end, "03/04/2027");
      await typeDate(user, start, "04/04/2027");
    } else {
      await typeDate(user, start, "04/04/2027");
      if (order === "previously valid end")
        await typeDate(user, end, "09/04/2027");
      await typeDate(user, end, "03/04/2027");
    }

    await user.click(submit);
    await waitFor(() => expect(submit).toBeEnabled());
    expect(end.validity.valid).toBe(true);
    expect(end).toHaveAttribute(
      "aria-describedby",
      expect.stringContaining("spa-project-create-end-error"),
    );
    expect(end).toHaveAccessibleDescription(/\S/);
    expect(mocks.create).not.toHaveBeenCalled();

    await typeDate(user, end, "05/04/2027");
    await user.click(submit);
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: new Date("2027-04-04"),
          endDate: new Date("2027-04-05"),
        }),
        expect.anything(),
      ),
    );
  },
  15_000,
);

it.each(["start", "end"] as const)(
  "replaces the date-order error with one inline parse error for the malformed %s",
  async (malformed) => {
    const { user, start, end, submit } = await fillProjectDetails();
    await typeDate(user, start, "04/04/2027");
    await typeDate(user, end, "03/04/2027");
    await user.click(submit);
    await waitFor(() => expect(submit).toBeEnabled());
    const orderError = document.getElementById(`${end.id}-error`);
    expect(orderError).toBeVisible();
    expect(orderError).not.toHaveAttribute("data-error-kind", "date-parse");

    const input = malformed === "start" ? start : end;
    const other = malformed === "start" ? end : start;
    await typeDate(user, input, "not a date");
    const parseError = () => document.getElementById(`${input.id}-error`);
    expect.soft(parseError()).toHaveAttribute("data-error-kind", "date-parse");
    const invalid = vi.fn();
    input.addEventListener("invalid", invalid);
    await user.click(submit);
    await waitFor(() => expect(submit).toBeEnabled());

    expect.soft(invalid).not.toHaveBeenCalled();
    expect.soft(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute(
      "aria-describedby",
      expect.stringContaining(`${input.id}-error`),
    );
    expect(parseError()).toBeVisible();
    expect(parseError()).toHaveAttribute("data-error-kind", "date-parse");
    expect(document.getElementById(`${other.id}-error`)).toBeNull();
    expect(mocks.create).not.toHaveBeenCalled();

    await typeDate(
      user,
      input,
      malformed === "start" ? "02/04/2027" : "05/04/2027",
    );
    expect(document.getElementById(`${start.id}-error`)).toBeNull();
    expect(document.getElementById(`${end.id}-error`)).toBeNull();
    expect(end).not.toHaveAttribute("aria-invalid", "true");
    await user.click(submit);
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: new Date(
            malformed === "start" ? "2027-04-02" : "2027-04-04",
          ),
          endDate: new Date(malformed === "start" ? "2027-04-03" : "2027-04-05"),
        }),
        expect.anything(),
      ),
    );
  },
);

it("clears the date-order error when a corrected start date is committed, without resubmitting", async () => {
  const { user, start, end, submit } = await fillProjectDetails();
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "03/04/2027");
  await user.click(submit);
  expect(end).toHaveAttribute("aria-invalid", "true");

  await typeDate(user, start, "02/04/2027");

  expect(end).not.toHaveAttribute("aria-invalid", "true");
  expect(document.getElementById(`${end.id}-error`)).toBeNull();
  expect(mocks.create).not.toHaveBeenCalled();
});

it("keeps the form's original Organization when the shell receives a different one", async () => {
  const { user, start, end, submit, renderHistoryEntry } =
    await fillProjectDetails();
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");

  renderHistoryEntry("other-organization");
  await user.click(submit);

  await waitFor(() =>
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ expectedOrganizationId: "form-organization" }),
      expect.anything(),
    ),
  );
});

it("does not flag an untouched end date when a start date is committed", async () => {
  const { user, start, end } = await fillProjectDetails();

  await typeDate(user, start, "04/04/2027");

  expect(end).not.toHaveAttribute("aria-invalid", "true");
  expect(document.getElementById(`${end.id}-error`)).toBeNull();
});

it("does not submit a previously valid date while its draft is malformed", async () => {
  const { user, start, end, submit } = await fillProjectDetails();
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");
  await user.clear(end);
  await user.type(end, "not a date");
  await user.keyboard("{Enter}");
  expect(end.validity.valid).toBe(false);
  expect(mocks.create).not.toHaveBeenCalled();

  await user.click(submit);
  expect(mocks.create).not.toHaveBeenCalled();

  await typeDate(user, end, "09/04/2027");
  expect(document.getElementById(`${end.id}-error`)).toBeNull();
  await user.click(submit);
  await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
});

it("opens the normal Project pane on success without replacing its saved layout or tab", async () => {
  const pane = shellPanelPreference("projects");
  const tab = panelSelectionPreference("project");
  writePreference(pane, { open: false, expanded: false, width: 540 });
  writePreference(tab, "manage");
  const { user, start, end, submit } = await fillProjectDetails();
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");

  await user.click(submit);
  await waitFor(() =>
    expect(mocks.replace).toHaveBeenCalledWith("/app/projects/created-project"),
  );
  expect(readBrowserPreference(pane)).toEqual({
    open: true,
    expanded: false,
    width: 540,
  });
  expect(readBrowserPreference(tab)).toBe("manage");
});

it("keeps a successfully created Project locked while navigation is pending", async () => {
  const { user, start, end, submit } = await fillProjectDetails();
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");

  await user.click(submit);
  await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  expect(window.location.search).toBe("?panel=new");
  for (const id of ["name", "location", "country", "start", "end", "welcome"]) {
    expect(screen.getByTestId(`spa-project-create-${id}`)).toBeDisabled();
  }
  expect(submit).toBeDisabled();
  expect(screen.getByTestId("spa-cancel-project")).toBeDisabled();
  expect(screen.getByTestId("shell-panel-close")).toBeDisabled();

  const form = screen.getByTestId<HTMLFormElement>("spa-create-project-form");
  await act(async () => form.requestSubmit());
  expect(mocks.create).toHaveBeenCalledOnce();
});

it("opens the confirmed Project while list refetch is still pending", async () => {
  const refetch = Promise.withResolvers<void>();
  const { user, start, end, submit, client } = await fillProjectDetails();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  invalidate.mockReturnValue(refetch.promise);
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");

  try {
    await user.click(submit);
    await waitFor(() =>
      expect(mocks.replace).toHaveBeenCalledWith("/app/projects/created-project"),
    );
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(invalidate.mock.calls).toEqual([
      [{ queryKey: ["list-hosted"] }],
      [{ queryKey: ["scopes"] }],
    ]);
  } finally {
    await act(async () => refetch.resolve());
  }
});

it("does not present a refresh failure as a failed Project write", async () => {
  const { user, start, end, submit } = await fillProjectDetails();
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.refresh.mockImplementationOnce(() => {
    throw new Error("Refresh unavailable");
  });

  try {
    await user.click(submit);
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
    expect(screen.queryByTestId("spa-notification")).not.toBeInTheDocument();
    expect(submit).toBeDisabled();
  } finally {
    log.mockRestore();
  }
});

it("unlocks the form and shell after a failed write and allows a retry", async () => {
  const { user, start, end, submit } = await fillProjectDetails();
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");
  mocks.create.mockRejectedValueOnce(new Error("Write unavailable"));

  await user.click(submit);
  const toast = await screen.findByTestId("spa-notification");
  expect(toast).toBeVisible();
  expect(toast).toHaveAttribute("data-notification-type", "error");
  expect(submit.closest("form")?.querySelector('[role="alert"]')).toBeNull();
  expect(submit).toBeEnabled();
  expect(screen.getByTestId("spa-cancel-project")).toBeEnabled();
  expect(screen.getByTestId("shell-panel-close")).toBeEnabled();
  expect(screen.getByTestId("spa-project-create-name")).toHaveValue("Workshop");
  expect(mocks.replace).not.toHaveBeenCalled();

  await user.click(submit);
  await waitFor(() => expect(mocks.replace).toHaveBeenCalledOnce());
  expect(mocks.create).toHaveBeenCalledTimes(2);
  const firstInput = mocks.create.mock.calls[0]?.[0];
  const retryInput = mocks.create.mock.calls[1]?.[0];
  expect(firstInput).toMatchObject({
    expectedOrganizationId: "form-organization",
    operationId: expect.stringMatching(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    ),
  });
  expect(retryInput).toMatchObject({
    expectedOrganizationId: firstInput.expectedOrganizationId,
    operationId: firstInput.operationId,
  });
});

it("refreshes Project lists on conflict and rotates the operation only after reopening", async () => {
  const { client, user, start, end, submit, renderHistoryEntry } =
    await fillProjectDetails();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const conflict = () =>
    new ORPCError("CONFLICT", {
      message: "private conflict detail",
      data: { reason: "PROJECT_CREATION_CONFLICT" },
    });
  mocks.create.mockImplementation(() => Promise.reject(conflict()));
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");

  await user.click(submit);
  await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
  expect(invalidate.mock.calls).toEqual([
    [{ queryKey: ["list-hosted"] }],
    [{ queryKey: ["scopes"] }],
  ]);
  expect(submit).toBeEnabled();
  expect(screen.getByTestId("spa-project-create-name")).toHaveValue("Workshop");
  const firstInput = mocks.create.mock.calls[0]?.[0];

  fireEvent.change(screen.getByTestId("spa-project-create-name"), {
    target: { value: "Edited Workshop" },
  });
  await user.click(submit);
  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(4));
  expect(mocks.create.mock.calls[1]?.[0]).toMatchObject({
    name: "Edited Workshop",
    operationId: firstInput.operationId,
  });
  expect(screen.getByTestId("spa-project-create-name")).toHaveValue(
    "Edited Workshop",
  );
  expect(mocks.replace).not.toHaveBeenCalled();

  await waitFor(() =>
    expect(screen.getByTestId("spa-cancel-project")).toBeEnabled(),
  );
  await user.click(screen.getByTestId("spa-cancel-project"));
  window.history.replaceState(null, "", "/en-GB/app/projects");
  renderHistoryEntry();
  expect(screen.queryByTestId("spa-create-project-form")).not.toBeInTheDocument();
  window.history.pushState(null, "", "/en-GB/app/projects?panel=new");
  renderHistoryEntry();
  expect(screen.getByTestId("spa-create-project-form")).toBeInTheDocument();
  fireEvent.change(screen.getByTestId("spa-project-create-name"), {
    target: { value: "Another Workshop" },
  });
  fireEvent.change(screen.getByTestId("spa-project-create-location"), {
    target: { value: "Berlin" },
  });
  await user.click(screen.getByRole("combobox"));
  await user.click(await screen.findByTestId("spa-country-option-DE"));
  await typeDate(
    user,
    screen.getByTestId("spa-project-create-start"),
    "04/04/2027",
  );
  await typeDate(
    user,
    screen.getByTestId("spa-project-create-end"),
    "09/04/2027",
  );
  await user.click(screen.getByTestId("spa-create-project"));

  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(3));
  expect(mocks.create.mock.calls[2]?.[0].operationId).not.toBe(
    firstInput.operationId,
  );
});

it("only locks Submit when history remounts creation during an abandoned write", async () => {
  const write = Promise.withResolvers<{ id: string }>();
  mocks.create.mockReturnValueOnce(write.promise);
  window.history.replaceState(null, "", "/en-GB/app/projects");
  window.history.pushState(null, "", "/en-GB/app/projects?panel=new");
  const { user, start, end, submit, renderHistoryEntry } =
    await fillProjectDetails();
  await typeDate(user, start, "04/04/2027");
  await typeDate(user, end, "09/04/2027");
  await user.click(submit);
  const close = () => screen.getByTestId("shell-panel-close");
  await waitFor(() => expect(close()).toBeDisabled());

  async function navigate(direction: "back" | "forward") {
    const changed = new Promise<void>((resolve) =>
      window.addEventListener("popstate", () => resolve(), { once: true }),
    );
    window.history[direction]();
    await changed;
    renderHistoryEntry();
  }

  await navigate("back");
  expect(submit).not.toBeInTheDocument();
  await navigate("forward");
  const reopenedSubmit = screen.getByTestId("spa-create-project");
  expect(reopenedSubmit).toBeDisabled();
  expect(close()).toBeEnabled();

  await act(async () => write.resolve({ id: "created-project" }));
  await waitFor(() => expect(reopenedSubmit).toBeEnabled());
  expect(mocks.replace).not.toHaveBeenCalled();
});
