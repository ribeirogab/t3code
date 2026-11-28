import { useAtomValue } from "@effect/atom-react";
import { Atom } from "effect/reactivity";

import { primaryServerSettingsAtom } from "~/state/server";

import { hasBotsEnvironmentAtom } from "./botsEnvironments";
import { sidebarFooterItemVisible, type SidebarFooterItem } from "./sidebarFooterItems.logic";

const sidebarFooterItemAtom = Atom.family((item: SidebarFooterItem) =>
  Atom.make((get) =>
    sidebarFooterItemVisible(
      get(primaryServerSettingsAtom).forkFeatures,
      item,
      item === "bots" && get(hasBotsEnvironmentAtom),
    ),
  ).pipe(Atom.withLabel(`fork-sidebar-footer:${item}`)),
);

export function useSidebarFooterItems() {
  return {
    fork: useAtomValue(sidebarFooterItemAtom("fork")),
    pullRequests: useAtomValue(sidebarFooterItemAtom("pullRequests")),
    issues: useAtomValue(sidebarFooterItemAtom("issues")),
    usage: useAtomValue(sidebarFooterItemAtom("usage")),
    bots: useAtomValue(sidebarFooterItemAtom("bots")),
  };
}
