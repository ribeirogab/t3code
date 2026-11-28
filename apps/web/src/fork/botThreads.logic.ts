import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

import { resolveSidebarRowStatus, resolveSidebarThreadStatus } from "~/components/Sidebar.logic";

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

export function listBotFolders(groups: readonly BotGroup<BotRun>[]): string[] {
  const folders = new Set<string>();
  for (const group of groups) if (group.folder !== null) folders.add(group.folder);
  return [...folders].toSorted((left, right) => left.localeCompare(right));
}

export function resolveBotFolderFilter(
  saved: string,
  groups: readonly BotGroup<BotRun>[],
): BotFolderFilter {
  if (saved === NO_BOT_FOLDER) return NO_BOT_FOLDER;
  return groups.some((group) => group.folder === saved) ? saved : ALL_BOT_FOLDERS;
}

export function filterBotGroups<T extends BotRun>(
  groups: readonly BotGroup<T>[],
  filter: BotFolderFilter,
): BotGroup<T>[] {
  if (filter === ALL_BOT_FOLDERS) return [...groups];
  const folder = filter === NO_BOT_FOLDER ? null : filter;
  return groups.filter((group) => group.folder === folder);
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
  const status = resolveSidebarThreadStatus(run);
  switch (status) {
    case "approval":
    case "input":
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

export type BotsDot = "attention" | "failed" | "working" | null;

export function resolveBotsDot(latestRuns: readonly BotRun[]): BotsDot {
  const states = new Set(latestRuns.map(resolveBotState));
  if (states.has("attention")) return "attention";
  if (latestRuns.some((run) => resolveSidebarRowStatus(run) === "failed")) return "failed";
  return states.has("working") ? "working" : null;
}

export interface BotOverviewCounts {
  readonly working: number;
  readonly failed: number;
  readonly idle: number;
  readonly runsThisWeek: number;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function botOverviewCounts(
  groups: readonly BotGroup<BotRun>[],
  nowMs: number,
): BotOverviewCounts {
  let working = 0;
  let failed = 0;
  let idle = 0;
  let runsThisWeek = 0;
  for (const group of groups) {
    const state = resolveBotState(latestBotRun(group));
    if (state === "working" || state === "attention") working += 1;
    else if (state === "failed") failed += 1;
    else if (state === "idle") idle += 1;
    for (const run of group.runs) {
      if (nowMs - Date.parse(run.createdAt) <= WEEK_MS) runsThisWeek += 1;
    }
  }
  return { working, failed, idle, runsThisWeek };
}

export interface BotRunPosition<T extends BotRun> {
  readonly group: BotGroup<T>;
  readonly number: number;
  readonly total: number;
  readonly previous: T | null;
  readonly next: T | null;
}

export function findBotRunPosition<T extends BotRun>(
  groups: readonly BotGroup<T>[],
  runKey: string,
): BotRunPosition<T> | null {
  for (const group of groups) {
    const index = group.runs.findIndex((run) => botRunKey(run) === runKey);
    if (index === -1) continue;
    return {
      group,
      number: index + 1,
      total: group.runs.length,
      previous: group.runs[index - 1] ?? null,
      next: group.runs[index + 1] ?? null,
    };
  }
  return null;
}

export type BotRowDetail =
  | { readonly kind: "error"; readonly text: string }
  | { readonly kind: "task"; readonly text: string; readonly at: string };

function firstLine(text: string): string {
  return (
    text
      .split("\n")
      .map((line) => line.replace(/^[#>*\-\s]+/, "").trim())
      .find((line) => line !== "") ?? ""
  );
}

export function resolveBotRowDetail(run: BotRun, state: BotState): BotRowDetail {
  const task = parseBotTitle(run.title).task;
  if (state === "failed") {
    const error = firstLine(run.runtime?.lastError ?? "");
    if (error !== "") return { kind: "error", text: error };
  }
  return { kind: "task", text: task, at: run.latestRun?.completedAt ?? run.updatedAt };
}

export function recentBotRuns(
  group: BotGroup<BotRun>,
  limit: number,
): { readonly key: string; readonly state: BotState }[] {
  return group.runs
    .slice(-limit)
    .map((run) => ({ key: botRunKey(run), state: resolveBotState(run) }));
}
