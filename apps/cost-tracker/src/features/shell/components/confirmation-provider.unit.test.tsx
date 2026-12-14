import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@ui-sdk/react/button";
import { Input } from "@ui-sdk/react/input";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { useRef } from "react";
import { beforeAll, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import {
  ConfirmationProvider,
  ConfirmationTrigger,
  useConfirmation,
  type ConfirmationOptions,
} from "@/features/shell/components/confirmation-provider";

const push = vi.hoisted(() => vi.fn());
vi.mock(import("next/navigation"), async (importOriginal) => ({
  ...(await importOriginal()),
  useRouter: () => ({
    push,
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    bfcacheId: "test-segment",
  }),
  usePathname: () => "/en-GB/app",
}));

beforeAll(() => {
  // jsdom does not implement the Popover or Web Animations APIs or lay out focus targets.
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
});

const question = {
  title: "Remove item?",
  description: "This cannot be undone.",
};

function Requester({
  options = question,
  onDecision,
  onRequest,
}: {
  options?: ConfirmationOptions;
  onDecision: (decision: boolean) => void;
  onRequest?: () => void;
}) {
  const confirm = useConfirmation();
  return (
    <Button
      data-testid="request-confirmation"
      onClick={() => {
        void confirm(options).then(onDecision);
        onRequest?.();
      }}
    >
      Request
    </Button>
  );
}

function actions(dialog: HTMLElement) {
  return {
    cancel: within(dialog).getByTestId("confirm-dialog-cancel"),
    close: within(dialog).getByTestId("confirm-dialog-close"),
    execute: within(dialog).getByTestId("confirm-dialog-execute"),
  };
}

it("waits for the choice, closes before resolving true and restores trigger focus", async () => {
  const user = userEvent.setup();
  const decision = vi.fn(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  render(
    <ConfirmationProvider>
      <Requester onDecision={decision} />
    </ConfirmationProvider>,
  );
  const trigger = screen.getByTestId("request-confirmation");
  await user.click(trigger);
  const dialog = await screen.findByRole("dialog");
  const { cancel, close, execute } = actions(dialog);
  expect(dialog).toHaveAccessibleName();
  expect(dialog).toHaveAccessibleDescription();
  expect(close).toHaveAccessibleName();
  expect(cancel).toHaveAccessibleName();
  expect(execute).toHaveAccessibleName();
  expect(decision).not.toHaveBeenCalled();
  await waitFor(() => expect(cancel).toHaveFocus());
  await user.click(execute);
  await waitFor(() => expect(decision).toHaveBeenCalledExactlyOnceWith(true));
  expect(trigger).toHaveFocus();
});

it.each(["cancel", "Enter on Cancel", "close", "Escape", "backdrop"] as const)(
  "resolves false on %s and restores focus",
  async (path) => {
    const user = userEvent.setup();
    const decision = vi.fn();
    const action = vi.fn();
    render(
      <ConfirmationProvider>
        <Requester
          options={{ ...question, onConfirm: action }}
          onDecision={decision}
        />
      </ConfirmationProvider>,
    );
    const trigger = screen.getByTestId("request-confirmation");
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(actions(dialog).cancel).toHaveFocus());
    if (path === "Escape") await user.keyboard("{Escape}");
    else if (path === "Enter on Cancel") await user.keyboard("{Enter}");
    else if (path === "backdrop") {
      await user.click(screen.getByTestId("confirm-dialog-backdrop"));
    } else await user.click(actions(dialog)[path]);
    await waitFor(() => expect(decision).toHaveBeenCalledExactlyOnceWith(false));
    expect(action).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  },
);

it("settles false when the requesting consumer unmounts and allows another request", async () => {
  const user = userEvent.setup();
  const decision = vi.fn();
  const provider = render(
    <ConfirmationProvider>
      <Requester onDecision={decision} />
    </ConfirmationProvider>,
  );
  await user.click(screen.getByTestId("request-confirmation"));
  await screen.findByRole("dialog");
  provider.rerender(<ConfirmationProvider>{null}</ConfirmationProvider>);
  await waitFor(() => expect(decision).toHaveBeenCalledExactlyOnceWith(false));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  provider.rerender(
    <ConfirmationProvider>
      <Requester onDecision={decision} />
    </ConfirmationProvider>,
  );
  await user.click(screen.getByTestId("request-confirmation"));
  await user.click(actions(await screen.findByRole("dialog")).execute);
  await waitFor(() => expect(decision.mock.calls).toEqual([[false], [true]]));
});

it("settles false if the requester is removed in the same commit as the request", async () => {
  const decision = vi.fn();
  const provider = render(
    <ConfirmationProvider>
      <Requester
        onDecision={decision}
        onRequest={() =>
          provider.rerender(<ConfirmationProvider>{null}</ConfirmationProvider>)
        }
      />
    </ConfirmationProvider>,
  );
  await userEvent.click(screen.getByTestId("request-confirmation"));
  await waitFor(() => expect(decision).toHaveBeenCalledExactlyOnceWith(false));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("keeps a confirmed action when the requester unmounts while closing", async () => {
  const decision = vi.fn();
  const onConfirm = vi.fn();
  const provider = render(
    <ConfirmationProvider>
      <Requester options={{ ...question, onConfirm }} onDecision={decision} />
    </ConfirmationProvider>,
  );
  await userEvent.click(screen.getByTestId("request-confirmation"));
  const { execute } = actions(await screen.findByRole("dialog"));
  act(() => {
    fireEvent.click(execute);
    provider.rerender(<ConfirmationProvider>{null}</ConfirmationProvider>);
  });
  await waitFor(() => expect(decision).toHaveBeenCalledExactlyOnceWith(true));
  expect(onConfirm).toHaveBeenCalledExactlyOnceWith(expect.any(FormData));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("settles false on provider teardown", async () => {
  const decision = vi.fn();
  const provider = render(
    <ConfirmationProvider>
      <Requester onDecision={decision} />
    </ConfirmationProvider>,
  );
  await userEvent.click(screen.getByTestId("request-confirmation"));
  await screen.findByRole("dialog");
  provider.unmount();
  await waitFor(() => expect(decision).toHaveBeenCalledExactlyOnceWith(false));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("declines another requester while the first is pending without replacing it", async () => {
  const user = userEvent.setup();
  const first = vi.fn();
  const second = vi.fn();
  function OtherRequester() {
    const confirm = useConfirmation();
    return (
      <Button
        data-testid="other-requester"
        onClick={() => {
          void confirm({ title: "Replace the request?" }).then(second);
        }}
      >
        Other
      </Button>
    );
  }
  render(
    <ConfirmationProvider>
      <Requester
        onDecision={first}
        onRequest={() => fireEvent.click(screen.getByTestId("other-requester"))}
      />
      <OtherRequester />
    </ConfirmationProvider>,
  );
  await user.click(screen.getByTestId("request-confirmation"));
  await waitFor(() => expect(second).toHaveBeenCalledExactlyOnceWith(false));
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(first).not.toHaveBeenCalled();
  await user.click(actions(screen.getByRole("dialog")).execute);
  await waitFor(() => expect(first).toHaveBeenCalledExactlyOnceWith(true));
});

it("keeps a required rich input interactive and starts the async action only after closing", async () => {
  const user = userEvent.setup();
  const decision = vi.fn();
  const work = Promise.withResolvers<void>();
  const action = vi.fn((payload: FormData) => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(payload.get("reason")).toBe("Updated records");
    return work.promise;
  });
  render(
    <ConfirmationProvider>
      <Requester
        options={{
          ...question,
          body: (
            <Input required name="reason" aria-label="Reason" pattern=".*\S.*" />
          ),
          onConfirm: action,
        }}
        onDecision={decision}
      />
    </ConfirmationProvider>,
  );
  await user.click(screen.getByTestId("request-confirmation"));
  const dialog = await screen.findByRole("dialog");
  const { cancel, execute } = actions(dialog);
  const input = within(dialog).getByRole("textbox");
  await waitFor(() => expect(cancel).toHaveFocus());
  expect(execute).toBeDisabled();
  await user.type(input, "   ");
  expect(execute).toBeDisabled();
  await user.keyboard("{Enter}");
  expect(decision).not.toHaveBeenCalled();
  expect(action).not.toHaveBeenCalled();
  await user.clear(input);
  await user.type(input, "Updated records");
  expect(execute).toBeEnabled();
  await user.keyboard("{Enter}{Enter}");
  await waitFor(() => expect(decision).toHaveBeenCalledExactlyOnceWith(true));
  expect(action).toHaveBeenCalledTimes(1);
  work.resolve();
});

it("contains keyboard focus and returns it to a stable trigger after the menu dismisses", async () => {
  const user = userEvent.setup();
  function MenuRequester() {
    const confirm = useConfirmation();
    const trigger = useRef<HTMLButtonElement>(null);
    return (
      <Menu>
        <MenuTrigger ref={trigger} data-testid="menu-trigger">
          Actions
        </MenuTrigger>
        <MenuContent>
          <MenuItem
            value="remove"
            onSelect={() => {
              void confirm({ ...question, returnFocus: () => trigger.current });
            }}
          >
            Remove
          </MenuItem>
        </MenuContent>
      </Menu>
    );
  }
  render(
    <ConfirmationProvider>
      <MenuRequester />
    </ConfirmationProvider>,
  );
  const trigger = screen.getByTestId("menu-trigger");
  trigger.focus();
  await user.keyboard("{Enter}");
  const item = await screen.findByRole("menuitem");
  await waitFor(() => expect(item).toHaveFocus());
  await user.keyboard("{Enter}");
  const dialog = await screen.findByRole("dialog");
  const { cancel, close, execute } = actions(dialog);
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await waitFor(() => expect(cancel).toHaveFocus());
  await user.tab();
  expect(execute).toHaveFocus();
  await user.tab();
  expect(close).toHaveFocus();
  await user.tab({ shift: true });
  expect(execute).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(trigger).toHaveFocus();
});

it("shares one dialog with declarative triggers and runs a sync callback only on Execute", async () => {
  const user = userEvent.setup();
  const action = vi.fn(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  const decision = vi.fn();
  render(
    <ConfirmationProvider>
      <Requester onDecision={decision} />
      <ConfirmationTrigger
        data-testid="declarative-trigger"
        confirmation={{
          ...question,
          confirmText: "Remove",
          cancelText: "Keep item",
          closeText: "Dismiss question",
          intent: "destructive",
          onConfirm: action,
        }}
      >
        Request removal
      </ConfirmationTrigger>
    </ConfirmationProvider>,
  );
  const trigger = screen.getByTestId("declarative-trigger");
  await user.click(trigger);
  await screen.findByRole("dialog");
  fireEvent.click(screen.getByTestId("request-confirmation"));
  await waitFor(() => expect(decision).toHaveBeenCalledExactlyOnceWith(false));
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  await user.click(actions(screen.getByRole("dialog")).cancel);
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(action).not.toHaveBeenCalled();
  expect(trigger).toHaveFocus();
  await user.click(trigger);
  await user.dblClick(actions(await screen.findByRole("dialog")).execute);
  await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
});

it("navigates to the localized route exactly once, after a declarative confirmation closes", async () => {
  const user = userEvent.setup();
  push.mockReset();
  push.mockImplementation(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  render(
    <ConfirmationProvider>
      <ConfirmationTrigger confirmation={{ ...question, href: "/app" }}>
        Continue
      </ConfirmationTrigger>
    </ConfirmationProvider>,
    { locale: "de" },
  );
  const trigger = screen.getByRole("button");
  await user.click(trigger);
  await user.click(actions(await screen.findByRole("dialog")).close);
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(push).not.toHaveBeenCalled();
  await user.click(trigger);
  await user.dblClick(actions(await screen.findByRole("dialog")).execute);
  await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
  expect(push.mock.calls[0]?.[0]).toBe("/de/app");
});
