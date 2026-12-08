import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  partitionThreadList,
  type PartitionableThread,
  type PartitionThreadListInput,
} from "@t3tools/client-runtime/state/thread-list";
import { sortActiveThreadsByOrderKey } from "@t3tools/client-runtime/state/thread-sort";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ContextMenuItem } from "@t3tools/contracts/ipc";
import * as DateTime from "effect/DateTime";

export type ParkedThreadMenuId = "park" | "unpark";

export type ParkedThreadShell = Pick<
  EnvironmentThreadShell,
  | "environmentId"
  | "id"
  | "hasPendingApprovals"
  | "hasPendingUserInput"
  | "pendingUserInputAt"
  | "pendingSubagentRequest"
  | "pendingGuestMessageCount"
  | "latestRun"
  | "lastVisitedAt"
  | "updatedAt"
> & {
  readonly source: Pick<EnvironmentThreadShell["source"], "pendingRuntimeRequest">;
};

function openRequestAt(thread: ParkedThreadShell): number | null {
  const request = thread.source.pendingRuntimeRequest;
  if (request != null) return DateTime.toEpochMillis(request.createdAt);
  if (thread.hasPendingUserInput && thread.pendingUserInputAt) {
    return Date.parse(thread.pendingUserInputAt);
  }
  const waiting =
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest != null ||
    (thread.pendingGuestMessageCount ?? 0) > 0;
  return waiting ? Date.parse(thread.updatedAt) : null;
}

function attentionAt(thread: ParkedThreadShell): number | null {
  const requestAt = openRequestAt(thread);
  if (requestAt !== null) return requestAt;
  if (thread.latestRun?.status !== "failed") return null;
  return Date.parse(thread.latestRun.completedAt ?? thread.updatedAt);
}

export function parkedThreadHasOpenRequest(thread: ParkedThreadShell): boolean {
  return openRequestAt(thread) !== null;
}

/** A parked thread that asks for the user returns to Active until the user opens it. */
export function resolveParkedPlacement(
  thread: ParkedThreadShell,
  parkedKeys: ReadonlySet<string> | null,
): "parked" | "surfaced" | null {
  if (!parkedKeys?.has(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)))) {
    return null;
  }
  const askedAt = attentionAt(thread);
  if (askedAt === null) return "parked";
  const visitedAt = thread.lastVisitedAt ? Date.parse(thread.lastVisitedAt) : Number.NaN;
  return visitedAt >= askedAt ? "parked" : "surfaced";
}

export function partitionParkedThreadList<T extends PartitionableThread & ParkedThreadShell>(
  parkedKeys: ReadonlySet<string> | null,
  input: Omit<PartitionThreadListInput<T>, "heldRow"> & {
    readonly heldRow?:
      | PartitionThreadListInput<T>["heldRow"]
      | { readonly key: string; readonly section: "parked" };
  },
) {
  const { heldRow, ...threadListInput } = input;
  const placement = (thread: T) => resolveParkedPlacement(thread, parkedKeys);
  const partition = partitionThreadList({
    ...threadListInput,
    heldRow: heldRow?.section === "parked" ? { key: heldRow.key, section: "active" } : heldRow,
    overrideThread: (thread, threadKey) =>
      input.overrideThread?.(thread, threadKey) ??
      (placement(thread) === null ? null : { section: "active", thread }),
  });
  const heldSection = (thread: T) =>
    heldRow?.key === scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))
      ? heldRow.section
      : undefined;
  const isParked = (thread: T) => {
    const section = heldSection(thread);
    return section === undefined ? placement(thread) === "parked" : section === "parked";
  };
  return {
    ...partition,
    activeThreads: partition.activeThreads.filter((thread) => !isParked(thread)),
    parkedThreads: sortActiveThreadsByOrderKey(partition.activeThreads.filter(isParked)),
    reorderableThreads: partition.visibleThreads.filter(
      (thread) => heldSection(thread) !== "parked" && placement(thread) === null,
    ),
  };
}

export function parkedThreadMenuItems(
  parked: boolean | null | undefined,
): ReadonlyArray<ContextMenuItem<ParkedThreadMenuId>> {
  if (parked == null) return [];
  return [
    parked
      ? { id: "unpark", label: "Unpark thread", icon: "square-parking" }
      : { id: "park", label: "Park thread", icon: "square-parking" },
  ];
}

export type ParkedThreadIds = ReadonlyMap<EnvironmentId, ReadonlySet<ThreadId>>;

export function resolveParkHoverAction(
  thread: Pick<EnvironmentThreadShell, "environmentId" | "id"> & {
    readonly lineage: Pick<EnvironmentThreadShell["lineage"], "parentThreadId">;
  },
  parkedThreadIds: ParkedThreadIds | null,
): ParkedThreadMenuId | null {
  if (thread.lineage.parentThreadId !== null) return null;
  const parked = parkedThreadIds?.get(thread.environmentId);
  if (parked === undefined) return null;
  return parked.has(thread.id) ? "unpark" : "park";
}
