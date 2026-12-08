import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { isListedThreadLineage } from "@t3tools/contracts/orchestrationV2";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Atom } from "effect/reactivity";
import * as Schema from "effect/Schema";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { environmentThreadShells } from "~/state/threads";

import { BOTS_PAGE_PATH, botsEnvironmentIdsAtom, botsRouteRunKey } from "./botsEnvironments";
import {
  ALL_BOT_FOLDERS,
  filterBotGroups,
  groupBotRuns,
  resolveBotFolderFilter,
  type BotFolderFilter,
  type BotGroup,
} from "./botThreads.logic";

export type BotThread = EnvironmentThreadShell;

const BOT_FOLDER_KEY = "t3code:fork:bot-folder";
const COLLAPSED_BOT_FOLDERS_KEY = "t3code:fork:bot-collapsed-folders";
const COLLAPSED_BOT_FOLDERS_SCHEMA = Schema.Array(Schema.String);

const botGroupsAtom = Atom.make((get): readonly BotGroup<BotThread>[] => {
  const ids = get(botsEnvironmentIdsAtom);
  if (ids.size === 0) return [];
  return groupBotRuns(
    get(environmentThreadShells.quietThreadShellsAtom).filter(
      (thread) =>
        ids.has(thread.environmentId) &&
        thread.archivedAt === null &&
        isListedThreadLineage(thread.lineage),
    ),
  );
}).pipe(Atom.withLabel("fork-bot-groups"));

export function useBotsEnvironmentIds(): ReadonlySet<EnvironmentId> {
  return useAtomValue(botsEnvironmentIdsAtom);
}

export function useBotGroups(): readonly BotGroup<BotThread>[] {
  return useAtomValue(botGroupsAtom);
}

export function useWithoutBotItems<T extends { readonly environmentId: EnvironmentId }>(
  items: readonly T[],
): readonly T[] {
  const ids = useAtomValue(botsEnvironmentIdsAtom);
  return ids.size === 0 ? items : items.filter((item) => !ids.has(item.environmentId));
}

export function useWithoutBotEnvironmentIds(
  environmentIds: readonly EnvironmentId[],
): readonly EnvironmentId[] {
  const ids = useAtomValue(botsEnvironmentIdsAtom);
  return ids.size === 0 ? environmentIds : environmentIds.filter((id) => !ids.has(id));
}

export function useBotsPage(): { readonly onBotsPage: boolean; readonly runKey: string | null } {
  const ids = useAtomValue(botsEnvironmentIdsAtom);
  const pathname = useLocation({ select: (location) => location.pathname });
  const runKey = botsRouteRunKey(pathname, ids);
  return { onBotsPage: pathname === BOTS_PAGE_PATH || runKey !== null, runKey };
}

export function useBotsSidebarListShown(searching: boolean): boolean {
  return useBotsPage().onBotsPage && !searching;
}

export function useBotFolderFilter(groups: readonly BotGroup<BotThread>[]) {
  const [saved, setSaved] = useLocalStorage(BOT_FOLDER_KEY, ALL_BOT_FOLDERS, Schema.String);
  const filter = resolveBotFolderFilter(saved, groups);
  return {
    filter,
    visibleGroups: filterBotGroups(groups, filter),
    setFilter: (next: BotFolderFilter) => setSaved(next),
  };
}

export function useCollapsedBotFolders() {
  const [collapsed, setCollapsed] = useLocalStorage(
    COLLAPSED_BOT_FOLDERS_KEY,
    [] as readonly string[],
    COLLAPSED_BOT_FOLDERS_SCHEMA,
  );
  return {
    collapsed: new Set(collapsed),
    toggle: (folder: string) =>
      setCollapsed((current) =>
        current.includes(folder)
          ? current.filter((entry) => entry !== folder)
          : [...current, folder],
      ),
  };
}

export function useOpenBotRun() {
  const navigate = useNavigate();
  return (run: Pick<BotThread, "environmentId" | "id">, options?: { readonly replace?: boolean }) =>
    navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: run.environmentId, threadId: run.id },
      replace: options?.replace ?? false,
    });
}
