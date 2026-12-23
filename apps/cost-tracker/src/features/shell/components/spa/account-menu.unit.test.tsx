import { expect, it, vi } from "vitest";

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

function renderMenu() {
  return render(
    <AccountIdentityProvider
      user={{ name: "Fixture User", email: "fixture@example.invalid" }}
    >
      <ConfirmationProvider>
        <SpaAccountMenu />
      </ConfirmationProvider>
    </AccountIdentityProvider>,
  );
}

it("keeps the account trigger disabled until hydration attaches the menu handlers", () => {
  state.hydrated = false;
  state.theme = null;
  const view = renderMenu();

  expect(view.getByTestId("spa-account-trigger")).toBeDisabled();
  view.unmount();
});

it("enables the account trigger once hydrated even while the theme is unresolved", () => {
  state.hydrated = true;
  state.theme = null;
  const view = renderMenu();

  // The theme preference gates only the theme submenu, not the whole menu:
  // Settings, language and logout must not wait on theme resolution (#506).
  expect(view.getByTestId("spa-account-trigger")).toBeEnabled();
  view.unmount();
});

it("enables the account trigger once hydrated with a resolved theme", () => {
  state.hydrated = true;
  state.theme = "system";
  const view = renderMenu();

  expect(view.getByTestId("spa-account-trigger")).toBeEnabled();
  view.unmount();
});
