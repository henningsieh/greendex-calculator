// @vitest-environment node

import { DEFAULT_LANGUAGE, LANGUAGE_CODES } from "@greendex/config/languages";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_BASE_URL: "https://trusted.example/base" },
}));

vi.mock("@/lib/orpc/protected-page-access", () => ({
  isProtectedPageDenied: vi.fn(async () => false),
}));

import { routing } from "@/lib/i18n/routing";
import { isProtectedPageDenied } from "@/lib/orpc/protected-page-access";
import { config, proxy } from "@/proxy";

function request(path: string, headers?: Record<string, string>) {
  return new NextRequest(new URL(path, "http://localhost:3001"), { headers });
}

// Better Auth's session cookie under its default (non-secure) prefix.
const SESSION = { cookie: "better-auth.session_token=token" };

function signedIn(path: string, headers: Record<string, string> = {}) {
  return request(path, { ...SESSION, ...headers });
}

describe("Cost Tracker locale proxy", () => {
  it("uses Calculator's prefix and shared language configuration", () => {
    expect(routing.locales).toEqual(LANGUAGE_CODES);
    expect(routing.defaultLocale).toBe(DEFAULT_LANGUAGE);
    expect(routing.localePrefix).toBe("always");
  });

  it.each([
    "/",
    "/login",
    "/register",
    "/projects?scope=hosted",
    "/setup-links/token",
    "/participant-invitations/token",
  ])(
    "internally rewrites legacy %s without changing the browser URL",
    async (path) => {
      const response = await proxy(signedIn(path));
      expect(response.status).toBe(200);
      expect(response.headers.has("location")).toBe(false);
      const destination = new URL(response.headers.get("x-middleware-rewrite")!);
      expect(destination.pathname).toBe(
        `/${DEFAULT_LANGUAGE}${path.split("?")[0] === "/" ? "" : path.split("?")[0]}`,
      );
      expect(destination.search).toBe(
        new URL(path, "http://localhost:3001").search,
      );
      expect(
        response.headers.get("x-middleware-request-x-next-intl-locale"),
      ).toBe(DEFAULT_LANGUAGE);
    },
  );

  it.each(LANGUAGE_CODES)("accepts explicit %s paths", async (locale) => {
    const response = await proxy(signedIn(`/${locale}/projects?scope=partner`));
    expect(response.status).toBe(200);
    expect(response.headers.has("location")).toBe(false);
    expect(response.headers.get("x-middleware-request-x-next-intl-locale")).toBe(
      locale,
    );
  });

  it.each(LANGUAGE_CODES)(
    "negotiates %s from Accept-Language",
    async (locale) => {
      const detected = await proxy(
        signedIn("/projects", { "accept-language": locale }),
      );
      expect(
        new URL(detected.headers.get("x-middleware-rewrite")!).pathname,
      ).toBe(`/${locale}/projects`);
    },
  );

  it("ignores NEXT_LOCALE because the URL is the only persisted language state", async () => {
    const response = await proxy(
      signedIn("/login", {
        cookie: `NEXT_LOCALE=fr; ${SESSION.cookie}`,
        "accept-language": "de",
      }),
    );
    expect(new URL(response.headers.get("x-middleware-rewrite")!).pathname).toBe(
      "/de/login",
    );
  });

  it.each([
    "/accept-invitation",
    "/accept-invitation/bad.token",
    "/accept-invitation/bad.token/extra.segment",
  ])(
    "handles malformed invitation path %s through the locale proxy",
    async (path) => {
      expect(unstable_doesMiddlewareMatch({ config, url: path })).toBe(true);
      const response = await proxy(request(path));
      expect(response.status).toBe(200);
      expect(response.headers.has("location")).toBe(false);
      expect(
        response.headers.get("x-middleware-request-x-next-intl-locale"),
      ).toBe("en-GB");
      expect(
        new URL(response.headers.get("x-middleware-rewrite")!).pathname,
      ).toBe(`/en-GB${path}`);
    },
  );

  it.each(LANGUAGE_CODES)(
    "routes undotted %s invitation paths through the proxy",
    async (locale) => {
      const url = `/${locale}/accept-invitation/badtoken`;
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
      const response = await proxy(request(url));
      expect(response.status).toBe(200);
      expect(response.headers.has("location")).toBe(false);
      expect(
        response.headers.get("x-middleware-request-x-next-intl-locale"),
      ).toBe(locale);
    },
  );

  it.each([
    ...LANGUAGE_CODES.map((locale) => `/${locale}/accept-invitation/bad.token`),
    ...LANGUAGE_CODES.map(
      (locale) => `/${locale}/accept-invitation/bad.token/extra.segment`,
    ),
  ])("leaves dotted localized invitation %s to its locale layout", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });

  it.each([
    "/api/auth/get-session",
    "/api/rpc/projects",
    "/_next/static/chunk.js",
    "/favicon.ico",
    "/projects/report.csv",
    "/en-GB/projects/report.csv",
    "/accept-invitation.png",
    "/en-GB/accept-invitation.png",
    "/api/accept-invitation/bad.token",
    "/_next/accept-invitation/bad.token",
  ])("excludes %s from the proxy", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });
});

describe("denied page responses", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([[{}], [{ rsc: "1" }]])(
    "returns a terminal HTML document for a denied request",
    async (headers) => {
      const fetchMock = vi.fn<typeof fetch>(
        async () =>
          new Response("<html>denied</html>", {
            headers: {
              "content-type": "text/html; charset=utf-8",
              location: "https://evil.example",
              "content-encoding": "gzip",
              "content-length": "1",
            },
          }),
      );
      vi.stubGlobal("fetch", fetchMock);
      vi.mocked(isProtectedPageDenied).mockResolvedValueOnce(true);
      const response = await proxy(
        signedIn("/de/projects/example/participants?view=all", {
          ...headers,
          host: "evil.example",
          cookie: `${SESSION.cookie}; sidebar_state=false; unrelated=secret`,
        }),
      );
      expect(response.status).toBe(403);
      expect(await response.text()).toBe("<html>denied</html>");
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(response.headers.get("content-encoding")).toBeNull();
      expect(response.headers.get("content-length")).toBeNull();
      expect(response.headers.get("content-type")).toBe(
        "text/html; charset=utf-8",
      );
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, options] = fetchMock.mock.calls[0]!;
      expect(String(url)).toBe("https://trusted.example/de/access-denied");
      expect(options).toMatchObject({
        headers: { cookie: `${SESSION.cookie}; sidebar_state=false` },
        redirect: "error",
        cache: "no-store",
        signal: expect.any(AbortSignal),
      });
    },
  );

  it("fails closed when the renderer does not return HTML", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(null, { status: 302, headers: { location: "/login" } }),
      ),
    );
    vi.mocked(isProtectedPageDenied).mockResolvedValueOnce(true);
    await expect(proxy(signedIn("/de/projects/example"))).rejects.toThrow(
      "Denial renderer failed",
    );
  });
});

describe("Cost Tracker anonymous gate", () => {
  it.each([
    "/projects",
    "/projects/seed-project",
    "/partnerships/seed-partnership/claim",
    "/organization",
    "/partner-organizations",
    "/claims",
    "/user-settings",
  ])("redirects an anonymous %s to the sign-in", async (path) => {
    const response = await proxy(request(path));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3001/login");
  });

  it.each(LANGUAGE_CODES)(
    "redirects an anonymous localized /%s/projects to the sign-in",
    async (locale) => {
      const response = await proxy(request(`/${locale}/projects`));
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        "http://localhost:3001/login",
      );
    },
  );

  it.each([
    "/",
    "/login",
    "/register",
    "/accept-invitation/token",
    "/participant",
    "/participant-invitations/token",
    "/participant-links/token",
    "/setup-links/token",
    "/design-system",
  ])("leaves the public %s reachable without a session", async (path) => {
    const response = await proxy(request(path));
    expect(response.status).toBe(200);
    expect(response.headers.has("location")).toBe(false);
  });

  it("accepts the __Secure- session cookie", async () => {
    const response = await proxy(
      request("/projects", {
        cookie: "__Secure-better-auth.session_token=token",
      }),
    );
    expect(response.status).toBe(200);
  });

  it("gates a protected request that only carries the locale cookie", async () => {
    const response = await proxy(
      request("/projects", { cookie: "NEXT_LOCALE=de" }),
    );
    expect(response.status).toBe(307);
  });
});
