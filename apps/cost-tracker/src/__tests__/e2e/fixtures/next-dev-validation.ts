import { expect } from "@playwright/test";
import { z } from "zod";

const mcpResponse = z.object({
  result: z.object({ content: z.tuple([z.object({ text: z.string() })]) }),
});

const requestInsights = z.object({
  requests: z.array(
    z.object({
      requestId: z.string(),
      kind: z.string(),
      url: z.string(),
      completedAt: z.number().optional(),
    }),
  ),
});

const errorState = z.object({
  configErrors: z.array(z.unknown()),
  sessionErrors: z.array(z.object({ url: z.string() })),
});

async function callNextDevTools<T>(
  url: URL,
  name: "get_request_insights" | "get_errors",
  schema: z.ZodType<T>,
): Promise<T | null> {
  const response = await fetch(new URL("/_next/mcp", url), {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: {} },
    }),
    redirect: "manual",
    signal: AbortSignal.timeout(8_000),
  });
  // The E2E suite also runs against existing production builds.
  if (
    response.status === 404 &&
    process.env.GREENDEX_REQUIRE_NEXT_DEVTOOLS !== "1"
  ) {
    return null;
  }
  if (!response.ok)
    throw new Error(`Next DevTools MCP returned ${response.status}`);

  const body = await response.text();
  const data = body.split("\n").find((line) => line.startsWith("data: "));
  const message = mcpResponse.safeParse(JSON.parse(data ? data.slice(6) : body));
  if (message.success) {
    const result = schema.safeParse(
      JSON.parse(message.data.result.content[0].text),
    );
    if (result.success) return result.data;
  }
  throw new Error(`Invalid Next DevTools MCP result for ${name}`);
}

export async function trackNextDevValidation(target: URL) {
  const initial = await callNextDevTools(
    target,
    "get_request_insights",
    requestInsights,
  );
  if (!initial) return null;
  const previous = new Set(initial.requests.map(({ requestId }) => requestId));

  return async () => {
    // Validation runs after the document response. End the test only after it
    // settles, while the browser and the signed-in fixture are still alive.
    await expect
      .poll(
        async () => {
          const state = await callNextDevTools(
            target,
            "get_request_insights",
            requestInsights,
          );
          return state?.requests.some(
            (request) =>
              request.kind === "instant-insights" &&
              request.completedAt !== undefined &&
              !previous.has(request.requestId) &&
              new URL(request.url, target).pathname === target.pathname,
          );
        },
        {
          timeout: 15_000,
          message: "Next dev completed background validation for this navigation",
        },
      )
      .toBe(true);

    const state = await callNextDevTools(target, "get_errors", errorState);
    expect(
      state,
      "Next dev returned diagnostics for an active browser",
    ).not.toBeNull();
    expect(state?.configErrors.length, "Next dev configuration errors").toBe(0);
    expect(
      state?.sessionErrors.filter(
        ({ url }) => new URL(url, target).pathname === target.pathname,
      ).length,
      "Next dev reported an error for the Claims navigation",
    ).toBe(0);
  };
}
