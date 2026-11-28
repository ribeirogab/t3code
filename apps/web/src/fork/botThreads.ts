import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isListedThreadLineage, type EnvironmentId } from "@t3tools/contracts";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Atom } from "effect/reactivity";
import * as Schema from "effect/Schema";

import { resolveSidebarFolderDot } from "~/components/Sidebar.logic";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { environmentThreadShells } from "~/state/threads";

import {
  BOTS_PAGE_PATH,
  botsEnvironmentIdsAtom,
  botsEnvironmentLabelAtom,
  botsRouteRunKey,
} from "./botsEnvironments";
import {
  ALL_BOT_FOLDERS,
  filterBotGroups,
  groupBotRuns,
  latestBotRun,
  listBotFolders,
  resolveBotFolderFilter,
  type BotFolderFilter,
  type BotGroup,
} from "./botThreads.logic";

export type BotThread = EnvironmentThreadShell;

const BOT_FOLDER_KEY = "t3code:fork:bot-folder";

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

const botsFooterDotAtom = Atom.make((get) => {
  const dot = resolveSidebarFolderDot(get(botGroupsAtom).map(latestBotRun));
  return dot === "unread" ? null : dot;
}).pipe(Atom.withLabel("fork-bots-footer-dot"));

export function useBotsEnvironmentIds(): ReadonlySet<EnvironmentId> {
  return useAtomValue(botsEnvironmentIdsAtom);
}

export function useBotsEnvironmentLabel(): string | null {
  return useAtomValue(botsEnvironmentLabelAtom);
}

export function useBotsFooterDot() {
  return useAtomValue(botsFooterDotAtom);
}

export function useBotGroups(): readonly BotGroup<BotThread>[] {
  return useAtomValue(botGroupsAtom);
}

export function useWithoutBotThreads<T extends { readonly environmentId: EnvironmentId }>(
  threads: readonly T[],
): readonly T[] {
  const ids = useAtomValue(botsEnvironmentIdsAtom);
  return ids.size === 0 ? threads : threads.filter((thread) => !ids.has(thread.environmentId));
}

export function useWithoutBotEnvironments(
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
    folders: listBotFolders(groups),
    visibleGroups: filterBotGroups(groups, filter),
    setFilter: (next: BotFolderFilter) => setSaved(next),
  };
}

export function useOpenBotRun() {
  const navigate = useNavigate();
  return (run: Pick<BotThread, "environmentId" | "id">) =>
    navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: run.environmentId, threadId: run.id },
    });
}
