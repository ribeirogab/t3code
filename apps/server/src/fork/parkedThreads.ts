import { CommandId, type ThreadId } from "@t3tools/contracts/baseSchemas";
import { forkFeatureActive } from "@t3tools/contracts/fork/forkFeatures";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import type { ServerSettings } from "@t3tools/contracts/settings";
import * as Cause from "effect/Cause";
import type * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";

import type * as Orchestrator from "../orchestration-v2/Orchestrator.ts";
import type * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";

type ParkedSettings = Pick<ServerSettings, "parkedThreadIds">;

export interface SettleDeps {
  readonly projections: Pick<ProjectionStore.ProjectionStoreV2Shape, "getThreadShell">;
  readonly orchestrator: Pick<Orchestrator.OrchestratorV2Shape, "dispatch">;
  readonly random: SecureRandom.SecureRandom["Service"];
  readonly isIdle: (thread: OrchestrationV2ThreadShell, nowMs: number) => boolean;
}

export function isParked(settings: ParkedSettings, threadId: ThreadId): boolean {
  return forkFeatureActive("parkedThreads") && settings.parkedThreadIds.includes(threadId);
}

export function withoutParked<T extends { readonly id: ThreadId }>(
  settings: ParkedSettings,
  threads: ReadonlyArray<T>,
): ReadonlyArray<T> {
  return threads.filter((thread) => !isParked(settings, thread.id));
}

export function settlementKey(settings: ParkedSettings): string {
  return forkFeatureActive("parkedThreads") ? JSON.stringify(settings.parkedThreadIds) : "";
}

function settleCommand(
  thread: OrchestrationV2ThreadShell,
  isIdle: (thread: OrchestrationV2ThreadShell) => boolean,
): "thread.auto-settle" | "thread.settle" | null {
  if (thread.settledOverride === "settled" || thread.status === "failed") return null;
  if (!isIdle({ ...thread, settledOverride: null })) return null;
  // thread.auto-settle refuses an explicit override, so an un-settled parked thread needs thread.settle.
  return thread.settledOverride === "active" ? "thread.settle" : "thread.auto-settle";
}

export const settle = Effect.fn("ParkedThreads.settle")(function* (
  deps: SettleDeps,
  settings: ParkedSettings,
  threadId: ThreadId | undefined,
) {
  const threadIds = settings.parkedThreadIds.filter(
    (parkedId) => (threadId === undefined || parkedId === threadId) && isParked(settings, parkedId),
  );
  if (threadIds.length === 0) return;
  const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
  yield* Effect.forEach(
    threadIds,
    (parkedId) =>
      Effect.gen(function* () {
        const thread = yield* deps.projections.getThreadShell(parkedId);
        if (thread === null) return;
        const type = settleCommand(thread, (shell) => deps.isIdle(shell, nowMs));
        if (type === null) return;
        const commandId = CommandId.make(
          `server:parked-settle:${parkedId}:${yield* deps.random.uuidV4()}`,
        );
        yield* deps.orchestrator.dispatch(
          type === "thread.auto-settle"
            ? { type, commandId, threadId: parkedId, snapshotAt: thread.updatedAt }
            : {
                type,
                commandId,
                threadId: parkedId,
                ...(thread.latestRunId === null ? {} : { expectedLatestRunId: thread.latestRunId }),
              },
        );
      }).pipe(
        Effect.catchCauseIf(
          (cause) => !Cause.hasInterruptsOnly(cause),
          (cause) =>
            Effect.logWarning("settling a parked thread skipped", {
              threadId: parkedId,
              cause: Cause.pretty(cause),
            }),
        ),
      ),
    { discard: true },
  );
});
