import { forkFeatureActive } from "@t3tools/contracts/fork/forkFeatures";
import * as Effect from "effect/Effect";

export function cgroupLineage(controlGroup: string): ReadonlyArray<string> {
  const segments = controlGroup.split("/").filter((segment) => segment.length > 0);
  return segments.map((_, index) => `/${segments.slice(0, index + 1).join("/")}`);
}

export function capsSwap(swapMax: string): boolean {
  const value = swapMax.trim();
  return value !== "" && value !== "max";
}

export interface AgentSwapSources {
  readonly hostHasSwap: Effect.Effect<boolean>;
  readonly agentSliceControlGroup: Effect.Effect<string>;
  readonly readCgroupFile: (controlGroup: string, file: string) => Effect.Effect<string>;
}

export function makeAgentsCanSwap(sources: AgentSwapSources): Effect.Effect<boolean> {
  let knownControlGroup = "";
  const agentSliceControlGroup = Effect.gen(function* () {
    if (knownControlGroup === "") knownControlGroup = yield* sources.agentSliceControlGroup;
    return knownControlGroup;
  });
  return Effect.gen(function* () {
    const hostHasSwap = yield* sources.hostHasSwap;
    if (!hostHasSwap || !forkFeatureActive("agentSwapCap")) return hostHasSwap;
    const lineage = cgroupLineage(yield* agentSliceControlGroup);
    const swapLimits = yield* Effect.forEach(lineage, (controlGroup) =>
      sources.readCgroupFile(controlGroup, "memory.swap.max"),
    );
    return !swapLimits.some(capsSwap);
  });
}
