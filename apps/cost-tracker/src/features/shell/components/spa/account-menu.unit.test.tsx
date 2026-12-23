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

vi.mock("@/hooks/use-hydrated", () => ({
  useHydrated: () => state.hydrated,
}));
vi.mock("@/lib/use-theme-preference", () => ({
  useThemePreference: () => ({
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
    <a href={href} {...props}>
      {children}
    </a>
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
  { hydrated: false, theme: null, trigger: "disabled", submenu: null },
  { hydrated: true, theme: null, trigger: "enabled", submenu: "disabled" },
  { hydrated: true, theme: "system", trigger: "enabled", submenu: "enabled" },
] as const)(
  "gates readiness separately for the trigger and theme submenu (hydrated=$hydrated, theme=$theme)",
  async ({ hydrated, theme, trigger, submenu }) => {
    renderMenu(hydrated, theme);

    const triggerButton = screen.getByTestId("spa-account-trigger");
    if (trigger === "enabled") expect(triggerButton).toBeEnabled();
    else expect(triggerButton).toBeDisabled();

    // The menu cannot open before hydration; the submenu gate is only
    // observable once the un-hydrated trigger guard no longer hides it.
    if (submenu === null) return;

    await userEvent.setup().click(triggerButton);
    const themeSubmenu = await screen.findByTestId("spa-account-theme");
    if (submenu === "enabled") {
      expect(themeSubmenu).not.toHaveAttribute("aria-disabled");
    } else {
      expect(themeSubmenu).toHaveAttribute("aria-disabled", "true");
    }
  },
);
