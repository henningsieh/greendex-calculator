import { beforeEach, expect, it, vi } from "vitest";

import { DELETE, GET, HEAD, PATCH, POST, PUT } from "./route";

const run = vi.hoisted(() => vi.fn((command: string) => command));
vi.mock("@/lib/orpc/router", async () => {
  const { os } = await import("@orpc/server");
  return {
    router: {
      groupOrganizerInvitations: {
        issue: os.handler(() => run("issue")),
        resend: os.handler(() => run("resend")),
        cancel: os.handler(() => run("cancel")),
        accept: os.handler(() => run("accept")),
        list: os.handler(() => run("list")),
      },
    },
  };
});

const handlers = { DELETE, GET, HEAD, PATCH, POST, PUT };
function call(method: keyof typeof handlers, procedure: string) {
  const headers =
    method === "POST" ? { "Content-Type": "application/json" } : undefined;
  return handlers[method](
    new Request(
      `http://localhost/api/rpc/groupOrganizerInvitations/${procedure}`,
      {
        method,
        headers,
        body: method === "POST" ? "{}" : undefined,
      },
    ),
  );
}

beforeEach(() => run.mockClear());

it.each(["issue", "resend", "cancel", "accept"])(
  "invokes %s only over POST",
  async (command) => {
    for (const method of ["GET", "HEAD", "PUT", "PATCH", "DELETE"] as const) {
      const response = await call(method, command);
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
    }
    expect(run).not.toHaveBeenCalled();
    const response = await call("POST", command);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ json: command });
    expect(run).toHaveBeenCalledExactlyOnceWith(command);
  },
);

it.each(["GET", "POST", "PUT", "PATCH", "DELETE"] as const)(
  "keeps %s on the invitation list",
  async (method) => {
    const response = await call(method, "list");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ json: "list" });
  },
);

it("does not enable HEAD on the list", async () => {
  expect((await call("HEAD", "list")).status).toBe(404);
  expect(run).not.toHaveBeenCalled();
});
