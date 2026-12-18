/** Explicit outcome of a list or search. A failed fetch is never an empty list. */
export type LoadPhase = "idle" | "loading" | "loaded" | "empty" | "partial" | "failed";

export type LoadFault = "network" | "http" | "corrupt" | "timeout" | "offline" | "aborted" | "missing";

export interface LoadState<T> {
  phase: LoadPhase;
  items: T[];
  fault: LoadFault | null;
}

export function phaseFromCounts(input: { attempted: number; failed: number; hits: number }): LoadPhase {
  if (input.failed > 0 && input.hits === 0) return "failed";
  if (input.failed > 0) return "partial";
  if (input.attempted === 0 || input.hits === 0) return "empty";
  return "loaded";
}

/** True when the screen may say the list has zero matches. Failures and partial loads may not. */
export function allowsEmptyCopy(phase: LoadPhase): boolean {
  return phase === "empty";
}
