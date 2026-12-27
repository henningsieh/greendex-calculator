import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, expect, it, vi } from "vitest";

import { renderWithMessages as render } from "@/__tests__/render-with-messages";
import { ConfirmationProvider } from "@/features/shell/components/confirmation-provider";
import { AccountIdentityProvider } from "@/features/shell/components/spa/account-identity";

const state = vi.hoisted(() => ({
  hydrated: false,
  theme: null as string | null,
}));

vi.mock("@/lib/use-theme-preference", () => ({
  useThemePreference: () => ({
    hydrated: state.hydrated,
    theme: state.theme,
    setTheme: vi.fn(),
    systemTheme: undefined,
  }),
}));
vi.mock("@/features/shell/components/spa/language-preference", () => ({
  useSpaLanguagePreference: () => ({
    locale: "en-GB",
    languages: [],
    changeLanguage: vi.fn(async () => undefined),
    isPending: false,
  }),
}));
vi.mock("@/features/shell/components/notifications", () => ({
  useNotifications: () => ({ show: vi.fn() }),
}));
vi.mock("@/lib/i18n/routing", () => ({
  getPathname: ({ href }: { href: string }) => href,
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <span data-link-href={href} {...props}>
      {children}
    </span>
  ),
  usePathname: () => "/app",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
  }),
}));
vi.mock("@/lib/orpc/orpc", () => ({
  orpc: { authentication: { signOut: vi.fn(async () => undefined) } },
}));

import { SpaAccountMenu } from "@/features/shell/components/spa/account-menu";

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

function renderMenu(hydrated: boolean, theme: string | null) {
  state.hydrated = hydrated;
  state.theme = theme;
  render(
    <AccountIdentityProvider
      user={{ name: "Fixture User", email: "fixture@example.invalid" }}
    >
      <ConfirmationProvider>
        <SpaAccountMenu />
      </ConfirmationProvider>
    </AccountIdentityProvider>,
  );
}

it.each([
  { hydrated: false, theme: null, trigger: "disabled" },
  { hydrated: true, theme: null, trigger: "enabled" },
  { hydrated: true, theme: "system", trigger: "enabled" },
] as const)(
  "gates readiness on hydration alone (hydrated=$hydrated, theme=$theme)",
  async ({ hydrated, theme, trigger }) => {
    renderMenu(hydrated, theme);

    const triggerButton = screen.getByTestId("spa-account-trigger");
    if (trigger === "disabled") {
      expect(triggerButton).toBeDisabled();
      return;
    }
    expect(triggerButton).toBeEnabled();

    await userEvent.setup().click(triggerButton);
    const themeSubmenu = await screen.findByTestId("spa-account-theme");
    expect(themeSubmenu).not.toHaveAttribute("aria-disabled");
  },
);
