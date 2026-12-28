export type ProjectCreationPhase = "editing" | "submitting" | "committed";

type ProjectCreationEvent =
  | { type: "submit"; ready: boolean }
  | { type: "submissionRejected" }
  | { type: "created" };

export const initialProjectCreationPhase = "editing";

export const projectCreationTransitions = [
  { from: null, event: "open", to: initialProjectCreationPhase },
  {
    from: "editing",
    event: "submit",
    to: "submitting",
    guard: "projectCreationReady",
  },
  { from: "submitting", event: "submissionRejected", to: "editing" },
  { from: "submitting", event: "created", to: "committed" },
] as const satisfies readonly {
  from: ProjectCreationPhase | null;
  event: ProjectCreationEvent["type"] | "open";
  to: ProjectCreationPhase;
  guard?: "projectCreationReady";
}[];

export function canEditProjectCreation(phase: ProjectCreationPhase) {
  return projectCreationTransitions.some(
    ({ from, event }) => from === phase && event === "submit",
  );
}

export function evaluateProjectCreation(
  phase: ProjectCreationPhase,
  event: ProjectCreationEvent,
):
  | { kind: "transition"; phase: ProjectCreationPhase }
  | { kind: "refused"; reason: "invalidEvent" | "notReady" } {
  const transition = projectCreationTransitions.find(
    (row) => row.from === phase && row.event === event.type,
  );
  if (!transition) return { kind: "refused", reason: "invalidEvent" };
  if ("guard" in transition && event.type === "submit" && !event.ready)
    return { kind: "refused", reason: "notReady" };
  return { kind: "transition", phase: transition.to };
}
