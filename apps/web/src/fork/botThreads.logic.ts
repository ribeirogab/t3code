import { formatRelativeTimeLabel } from "@t3tools/client-runtime/relative-time";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  resolveThreadWorkingStartedAt,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { formatDuration } from "@t3tools/shared/orchestrationTimingCopy";

import type { TimelineEntry } from "~/session-logic";
import { mSource } from "gt-react";

export interface BotTitle {
  readonly folder: string | null;
  readonly bot: string;
  readonly task: string;
}

const BOT_TITLE_PATTERN = /^(?:([^\s/:]+)\/)?([^/:]{1,40}?):\s+(\S[\s\S]*)$/;

export function parseBotTitle(title: string): BotTitle {
  const trimmed = title.trim();
  const match = BOT_TITLE_PATTERN.exec(trimmed);
  const bot = match?.[2]?.trim() ?? "";
  if (match === null || bot === "") return { folder: null, bot: trimmed, task: trimmed };
  return { folder: match[1] ?? null, bot, task: match[3]!.trim() };
}

export type BotRun = Pick<
  EnvironmentThreadShell,
  | "environmentId"
  | "id"
  | "title"
  | "createdAt"
  | "updatedAt"
  | "runtime"
  | "latestRun"
  | "hasPendingApprovals"
  | "hasPendingUserInput"
  | "pendingUserInputAt"
  | "pendingSubagentRequest"
  | "pendingGuestMessageCount"
  | "blockedOnThreadWait"
  | "connectionPhase"
  | "pendingBackgroundTasks"
  | "lastVisitedAt"
  | "hasActionableProposedPlan"
  | "interactionMode"
>;

export interface BotGroup<T extends BotRun> {
  readonly key: string;
  readonly name: string;
  readonly folder: string | null;
  readonly runs: readonly T[];
}

export function botRunKey(run: Pick<BotRun, "environmentId" | "id">): string {
  return scopedThreadKey(scopeThreadRef(run.environmentId, run.id));
}

function byCreatedAt(left: BotRun, right: BotRun): number {
  return left.createdAt.localeCompare(right.createdAt);
}

export function latestBotRun<T extends BotRun>(group: BotGroup<T>): T {
  return group.runs.at(-1)!;
}

export function groupBotRuns<T extends BotRun>(runs: readonly T[]): BotGroup<T>[] {
  const groups = new Map<string, { folder: string | null; runs: T[] }>();
  for (const run of runs) {
    const { folder, bot } = parseBotTitle(run.title);
    const key = `${folder ?? ""}/${bot.toLowerCase()}`;
    const group = groups.get(key);
    if (group) group.runs.push(run);
    else groups.set(key, { folder, runs: [run] });
  }
  return Array.from(groups, ([key, group]) => {
    const sorted = group.runs.toSorted(byCreatedAt);
    return {
      key,
      name: parseBotTitle(sorted.at(-1)!.title).bot,
      folder: group.folder,
      runs: sorted,
    };
  }).toSorted((left, right) =>
    latestBotRun(right).updatedAt.localeCompare(latestBotRun(left).updatedAt),
  );
}

export const ALL_BOT_FOLDERS = "/all";
export const NO_BOT_FOLDER = "/none";

export type BotFolderFilter = typeof ALL_BOT_FOLDERS | typeof NO_BOT_FOLDER | string;

function botFolderKey(folder: string | null): string {
  return folder ?? NO_BOT_FOLDER;
}

export function botFolderLabel(filter: BotFolderFilter): string {
  if (filter === ALL_BOT_FOLDERS) return "All environments";
  if (filter === NO_BOT_FOLDER) return "No environment";
  return filter;
}

export function resolveBotFolderFilter(
  saved: string,
  groups: readonly BotGroup<BotRun>[],
): BotFolderFilter {
  if (saved === ALL_BOT_FOLDERS) return ALL_BOT_FOLDERS;
  return groups.some((group) => botFolderKey(group.folder) === saved) ? saved : ALL_BOT_FOLDERS;
}

export function filterBotGroups<T extends BotRun>(
  groups: readonly BotGroup<T>[],
  filter: BotFolderFilter,
): BotGroup<T>[] {
  if (filter === ALL_BOT_FOLDERS) return [...groups];
  return groups.filter((group) => botFolderKey(group.folder) === filter);
}

interface BotSection<T extends BotRun> {
  readonly folder: string;
  readonly groups: readonly BotGroup<T>[];
}

function bySectionOrder(left: string, right: string): number {
  if (left === NO_BOT_FOLDER) return 1;
  if (right === NO_BOT_FOLDER) return -1;
  return left.localeCompare(right);
}

export function sectionBotGroups<T extends BotRun>(
  groups: readonly BotGroup<T>[],
): BotSection<T>[] {
  const sections = new Map<string, BotGroup<T>[]>();
  for (const group of groups) {
    const folder = botFolderKey(group.folder);
    const section = sections.get(folder);
    if (section) section.push(group);
    else sections.set(folder, [group]);
  }
  return [...sections.keys()]
    .toSorted(bySectionOrder)
    .map((folder) => ({ folder, groups: sections.get(folder)! }));
}

export type BotState =
  | "working"
  | "attention"
  | "failed"
  | "idle"
  | "connecting"
  | "reconnecting"
  | "offline";

function connectionState(run: BotRun): BotState | null {
  switch (run.connectionPhase) {
    case "connecting":
    case "reconnecting":
      return run.connectionPhase;
    case "offline":
    case "error":
    case "unsupported":
      return "offline";
    default:
      return null;
  }
}

export function resolveBotState(run: BotRun): BotState {
  const status = resolveThreadListStatus(run);
  switch (status) {
    case "approval":
    case "input":
    case "action":
    case "request":
      return "attention";
    case "connecting":
    case "reconnecting":
    case "offline":
      return status;
  }
  const connection = connectionState(run);
  if (connection !== null) return connection;
  switch (status) {
    case "preparing":
    case "working":
      return "working";
    case "waiting":
      return run.runtime?.status === "running" ? "working" : "idle";
    case "failed":
    case "limited":
      return "failed";
    case "ready":
      return run.latestRun?.status === "failed" ? "failed" : "idle";
  }
}

const OPEN_ORDER: readonly BotState[] = ["attention", "working", "failed", "idle"];

export function pickBotRunToOpen<T extends BotRun>(groups: readonly BotGroup<T>[]): T | null {
  for (const state of OPEN_ORDER) {
    const group = groups.find((candidate) => resolveBotState(latestBotRun(candidate)) === state);
    if (group) return latestBotRun(group);
  }
  const first = groups[0];
  return first ? latestBotRun(first) : null;
}

export interface BotStateCounts {
  readonly attention: number;
  readonly working: number;
  readonly failed: number;
}

export function countBotStates(groups: readonly BotGroup<BotRun>[]): BotStateCounts {
  let attention = 0;
  let working = 0;
  let failed = 0;
  for (const group of groups) {
    const state = resolveBotState(latestBotRun(group));
    if (state === "attention") attention += 1;
    else if (state === "working") working += 1;
    else if (state === "failed") failed += 1;
  }
  return { attention, working, failed };
}

export interface BotRunPosition<T extends BotRun> {
  readonly group: BotGroup<T>;
  readonly number: number;
}

export function findBotRunPosition<T extends BotRun>(
  groups: readonly BotGroup<T>[],
  runKey: string,
): BotRunPosition<T> | null {
  for (const group of groups) {
    const index = group.runs.findIndex((run) => botRunKey(run) === runKey);
    if (index !== -1) return { group, number: index + 1 };
  }
  return null;
}

export type BotRowDetail =
  | { readonly kind: "error"; readonly text: string }
  | { readonly kind: "task"; readonly text: string };

function firstLine(text: string): string {
  return (
    text
      .split("\n")
      .map((line) => line.replace(/^[#>*\-\s]+/, "").trim())
      .find((line) => line !== "") ?? ""
  );
}

export function resolveBotRowDetail(run: BotRun, state: BotState): BotRowDetail {
  if (state === "failed") {
    const error = firstLine(run.runtime?.lastError ?? "");
    if (error !== "") return { kind: "error", text: error };
  }
  return { kind: "task", text: parseBotTitle(run.title).task };
}

function runStartedAt(run: BotRun): string {
  return resolveThreadWorkingStartedAt(run) ?? run.latestRun?.startedAt ?? run.createdAt;
}

function runEndedAt(run: BotRun): string {
  return run.latestRun?.completedAt ?? run.updatedAt;
}

export function botRunSince(run: BotRun, state: BotState): string {
  if (state === "working") return runStartedAt(run);
  if (state === "attention") return run.pendingUserInputAt ?? run.updatedAt;
  if (state === "failed" || state === "idle") return runEndedAt(run);
  return run.updatedAt;
}

function formatBotDuration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return seconds < 60 ? `${seconds}s` : formatDuration(seconds * 1000);
}

function ago(at: string, nowMs: number): string {
  return formatRelativeTimeLabel(at, mSource, nowMs) || "just now";
}

function runDuration(run: BotRun): string | null {
  const startedAt = run.latestRun?.startedAt;
  const completedAt = run.latestRun?.completedAt;
  if (!startedAt || !completedAt) return null;
  return formatDuration(Date.parse(completedAt) - Date.parse(startedAt));
}

export function botRunStatusText(run: BotRun, state: BotState, nowMs: number): string | null {
  const since = botRunSince(run, state);
  const duration = runDuration(run);
  switch (state) {
    case "working":
      return `Working for ${formatBotDuration(nowMs - Date.parse(since))}`;
    case "attention":
      return `Waiting for you for ${formatBotDuration(nowMs - Date.parse(since))}`;
    case "failed":
      return `Failed ${ago(since, nowMs)}${duration === null ? "" : `, after ${duration}`}`;
    case "idle":
      if (run.latestRun === null) return null;
      return `Finished ${ago(since, nowMs)}${duration === null ? "" : `, took ${duration}`}`;
    default:
      return null;
  }
}

export function withoutBotPrompt(
  entries: ReadonlyArray<TimelineEntry>,
): ReadonlyArray<TimelineEntry> {
  const index = entries.findIndex(
    (entry) => entry.kind === "message" && entry.message.role === "user",
  );
  return index === -1 ? entries : entries.toSpliced(index, 1);
}
