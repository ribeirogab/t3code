import { isForkFeatureOn, type ForkFeatureSettings } from "@t3tools/contracts";

import type { ForkFeature } from "./forkFeatures";

export type SidebarFooterItem = "fork" | "pullRequests" | "issues" | "usage" | "bots";

const HIDDEN_SIDEBAR_FOOTER_ITEMS = {
  pullRequests: "hideSidebarFooterPullRequests",
  issues: "hideSidebarFooterIssues",
  usage: "hideSidebarFooterUsage",
} as const satisfies Record<Exclude<SidebarFooterItem, "fork" | "bots">, ForkFeature>;

export function sidebarFooterItemVisible(
  settings: ForkFeatureSettings,
  item: SidebarFooterItem,
  hasBotsEnvironment = false,
): boolean {
  if (item === "fork") return isForkFeatureOn(settings, "sidebarFooterFork");
  if (item === "bots") return hasBotsEnvironment && isForkFeatureOn(settings, "botThreads");
  return !isForkFeatureOn(settings, HIDDEN_SIDEBAR_FOOTER_ITEMS[item]);
}
