import { describe, expect, it } from "@effect/vitest";
import { RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { overrideForkFeatureSettings } from "@t3tools/contracts/fork/forkFeatures";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";

import * as ParkedThreads from "./parkedThreads.ts";

const parked = ThreadId.make("thread-parked");
const other = ThreadId.make("thread-other");
const settings = { parkedThreadIds: [parked] };

type DispatchCommand = Parameters<ParkedThreads.SettleDeps["orchestrator"]["dispatch"]>[0];

function shell(
  id: string,
  overrides: Partial<OrchestrationV2ThreadShell> = {},
): OrchestrationV2ThreadShell {
  return {
    id: ThreadId.make(id),
    status: "completed",
    settledOverride: null,
    activityRunStatus: null,
    latestRunId: RunId.make(`run:${id}`),
    updatedAt: DateTime.makeUnsafe("2026-08-28T11:00:00.000Z"),
    ...overrides,
  } as unknown as OrchestrationV2ThreadShell;
}

function makeDeps(shells: ReadonlyArray<OrchestrationV2ThreadShell>) {
  const dispatched: Array<DispatchCommand> = [];
  const deps: ParkedThreads.SettleDeps = {
    projections: {
      getThreadShell: (threadId) =>
        Effect.succeed(shells.find((thread) => thread.id === threadId) ?? null),
    },
    orchestrator: {
      dispatch: (command) =>
        Effect.sync(() => {
          dispatched.push(command);
          return { sequence: dispatched.length, storedEvents: [] };
        }),
    },
    random: SecureRandom.make((size) => new Uint8Array(size).fill(1)),
    isIdle: (thread) => thread.settledOverride === null && thread.activityRunStatus === null,
  };
  return { deps, dispatched };
}

describe("isParked", () => {
  it("holds only the parked ids while the feature is on", () => {
    expect(ParkedThreads.isParked(settings, parked)).toBe(true);
    expect(ParkedThreads.isParked(settings, other)).toBe(false);
    expect(ParkedThreads.withoutParked(settings, [{ id: parked }, { id: other }])).toEqual([
      { id: other },
    ]);
  });

  it("parks nothing when the feature or the master switch is off", () => {
    {
      using _off = overrideForkFeatureSettings({ features: { parkedThreads: false } });
      expect(ParkedThreads.isParked(settings, parked)).toBe(false);
      expect(ParkedThreads.withoutParked(settings, [{ id: parked }])).toEqual([{ id: parked }]);
    }
    using _master = overrideForkFeatureSettings({ master: false });
    expect(ParkedThreads.isParked(settings, parked)).toBe(false);
  });
});

describe("settle", () => {
  it.effect("settles idle parked threads and leaves settled, failed, busy and other ones", () =>
    Effect.gen(function* () {
      const shells = [
        shell("idle"),
        shell("unsettled", { settledOverride: "active" }),
        shell("settled", { settledOverride: "settled" }),
        shell("failed", { status: "failed" }),
        shell("busy", { activityRunStatus: "running" }),
        shell("not-parked"),
      ];
      const parkedThreadIds = shells.slice(0, 5).map((thread) => thread.id);
      const { deps, dispatched } = makeDeps(shells);

      yield* ParkedThreads.settle(deps, { parkedThreadIds }, undefined);
      expect(dispatched).toMatchObject([
        { type: "thread.auto-settle", threadId: "idle", snapshotAt: shells[0]!.updatedAt },
        { type: "thread.settle", threadId: "unsettled", expectedLatestRunId: "run:unsettled" },
      ]);

      yield* ParkedThreads.settle(deps, { parkedThreadIds }, ThreadId.make("idle"));
      expect(dispatched).toMatchObject([
        { threadId: "idle" },
        { threadId: "unsettled" },
        { threadId: "idle" },
      ]);
    }),
  );
});
