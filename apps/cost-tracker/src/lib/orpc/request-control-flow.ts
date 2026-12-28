import { unstable_rethrow } from "next/navigation";

export function rethrowRequestControlFlow(error: unknown) {
  unstable_rethrow(error);
  if (error instanceof Error && error.name === "AbortError") throw error;
}
