import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, RuntimeRequestId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import {
  parkedThreadHasOpenRequest,
  partitionParkedThreadList,
  resolveParkedPlacement,
  resolveParkHoverAction,
  type ParkedThreadIds,
  type ParkedThreadShell,
} from "./parkedThreads.logic";

const environmentId = EnvironmentId.make("env");
const threadId = ThreadId.make("thread");
const parkedKeys = new Set([scopedThreadKey(scopeThreadRef(environmentId, threadId))]);

function shell(overrides: Partial<ParkedThreadShell> = {}): ParkedThreadShell {
  return {
    environmentId,
    id: threadId,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    pendingUserInputAt: null,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    latestRun: null,
    lastVisitedAt: "2026-11-13T10:00:00.000Z",
    updatedAt: "2026-11-13T09:00:00.000Z",
    source: { pendingRuntimeRequest: null },
    ...overrides,
  };
}

function approvalAt(createdAt: string): Partial<ParkedThreadShell> {
  return {
    hasPendingApprovals: true,
    source: {
      pendingRuntimeRequest: {
        id: RuntimeRequestId.make("request"),
        kind: "command",
        createdAt: DateTime.makeUnsafe(createdAt),
      },
    },
  };
}

function failedRunAt(completedAt: string) {
  return { status: "failed", completedAt } as unknown as ParkedThreadShell["latestRun"];
}

function withoutVisitTracking(thread: ParkedThreadShell): ParkedThreadShell {
  const { lastVisitedAt: _lastVisitedAt, ...rest } = thread;
  return rest;
}

const placementCases: ReadonlyArray<{
  readonly name: string;
  readonly thread: ParkedThreadShell;
  readonly keys: ReadonlySet<string> | null;
  readonly expected: "parked" | "surfaced" | null;
}> = [
  { name: "an unparked thread", thread: shell(), keys: new Set(), expected: null },
  { name: "a parked thread with the feature off", thread: shell(), keys: null, expected: null },
  { name: "an idle parked thread", thread: shell(), keys: parkedKeys, expected: "parked" },
  {
    name: "a parked thread asking for approval after the last visit",
    thread: shell(approvalAt("2026-11-13T11:00:00.000Z")),
    keys: parkedKeys,
    expected: "surfaced",
  },
  {
    name: "a parked thread whose open approval the user already saw",
    thread: shell(approvalAt("2026-11-13T09:30:00.000Z")),
    keys: parkedKeys,
    expected: "parked",
  },
  {
    name: "a parked thread with a question that has no request time",
    thread: shell({ hasPendingUserInput: true, updatedAt: "2026-11-13T11:00:00.000Z" }),
    keys: parkedKeys,
    expected: "surfaced",
  },
  {
    name: "a parked thread whose run failed after the last visit",
    thread: shell({ latestRun: failedRunAt("2026-11-13T11:00:00.000Z") }),
    keys: parkedKeys,
    expected: "surfaced",
  },
  {
    name: "a parked thread whose failure the user already saw",
    thread: shell({ latestRun: failedRunAt("2026-11-12T11:00:00.000Z") }),
    keys: parkedKeys,
    expected: "parked",
  },
  {
    name: "a parked thread asking on a server without visit tracking",
    thread: withoutVisitTracking(shell(approvalAt("2026-11-13T09:30:00.000Z"))),
    keys: parkedKeys,
    expected: "surfaced",
  },
];

describe("resolveParkedPlacement", () => {
  it.each(placementCases)("places $name", ({ thread, keys, expected }) => {
    expect(resolveParkedPlacement(thread, keys)).toBe(expected);
  });
});

describe("parkedThreadHasOpenRequest", () => {
  it("counts requests for the user but not an old failure", () => {
    expect(parkedThreadHasOpenRequest(shell(approvalAt("2026-11-13T09:30:00.000Z")))).toBe(true);
    expect(parkedThreadHasOpenRequest(shell({ pendingGuestMessageCount: 1 }))).toBe(true);
    expect(
      parkedThreadHasOpenRequest(shell({ latestRun: failedRunAt("2026-11-13T11:00:00.000Z") })),
    ).toBe(false);
  });
});

const hoverActionCases: ReadonlyArray<{
  readonly name: string;
  readonly parentThreadId: ThreadId | null;
  readonly parkedThreadIds: ParkedThreadIds | null;
  readonly expected: "park" | "unpark" | null;
}> = [
  {
    name: "an unparked thread",
    parentThreadId: null,
    parkedThreadIds: new Map([[environmentId, new Set()]]),
    expected: "park",
  },
  {
    name: "a parked thread",
    parentThreadId: null,
    parkedThreadIds: new Map([[environmentId, new Set([threadId])]]),
    expected: "unpark",
  },
  {
    name: "a thread with the feature off",
    parentThreadId: null,
    parkedThreadIds: null,
    expected: null,
  },
  {
    name: "a thread whose server settings are not loaded",
    parentThreadId: null,
    parkedThreadIds: new Map(),
    expected: null,
  },
  {
    name: "a child thread",
    parentThreadId: ThreadId.make("parent"),
    parkedThreadIds: new Map([[environmentId, new Set()]]),
    expected: null,
  },
];

describe("resolveParkHoverAction", () => {
  it.each(hoverActionCases)("offers $expected for $name", (testCase) => {
    const thread = {
      environmentId,
      id: threadId,
      lineage: { parentThreadId: testCase.parentThreadId },
    };
    expect(resolveParkHoverAction(thread, testCase.parkedThreadIds)).toBe(testCase.expected);
  });
});

describe("partitionParkedThreadList", () => {
  const thread = (id: string, overrides: Partial<ParkedThreadShell> = {}) =>
    ({
      ...shell({ id: ThreadId.make(id), ...overrides }),
      archivedAt: null,
      createdAt: "2026-11-01T00:00:00.000Z",
      lineage: { parentThreadId: null },
      pinnedAt: null,
      settledOverride: "settled",
    }) as unknown as EnvironmentThreadShell;

  it("shelves parked threads, lists surfaced ones in Active, and lets neither drag", () => {
    const parked = thread("parked");
    const surfaced = thread("surfaced", approvalAt("2026-11-13T11:00:00.000Z"));
    const settled = thread("settled");
    const keys = new Set(
      [parked, surfaced].map((t) => scopedThreadKey(scopeThreadRef(t.environmentId, t.id))),
    );
    const ids = (threads: ReadonlyArray<EnvironmentThreadShell>) => threads.map((t) => t.id);

    const partition = partitionParkedThreadList(keys, {
      threads: [parked, surfaced, settled],
      now: "2026-11-13T12:00:00.000Z",
    });

    expect(ids(partition.parkedThreads)).toEqual(["parked"]);
    expect(ids(partition.activeThreads)).toEqual(["surfaced"]);
    expect(ids(partition.settledThreads)).toEqual(["settled"]);
    expect(ids(partition.reorderableThreads)).toEqual(["settled"]);
    expect(
      ids(
        partitionParkedThreadList(null, { threads: [parked], now: "2026-11-13T12:00:00.000Z" })
          .settledThreads,
      ),
    ).toEqual(["parked"]);
  });

  it.each([
    { section: "parked", overrides: approvalAt("2026-11-13T11:00:00.000Z") },
    { section: "active", overrides: {} },
  ] as const)("keeps the row in $section during a rename", ({ section, overrides }) => {
    const renamed = thread("renamed", overrides);
    const key = scopedThreadKey(scopeThreadRef(renamed.environmentId, renamed.id));
    const partition = partitionParkedThreadList(new Set([key]), {
      threads: [renamed],
      now: "2026-11-13T12:00:00.000Z",
      heldRow: { key, section },
    });

    expect(partition.activeThreads).toEqual(section === "active" ? [renamed] : []);
    expect(partition.parkedThreads).toEqual(section === "parked" ? [renamed] : []);
    expect(partition.reorderableThreads).toEqual([]);
  });
});
