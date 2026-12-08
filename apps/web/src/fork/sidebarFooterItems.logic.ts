import { isForkFeatureOn, type ForkFeatureSettings } from "@t3tools/contracts/fork/forkFeatures";

export type SidebarFooterItem = "fork" | "bots";

export function sidebarFooterItemVisible(
  settings: ForkFeatureSettings,
  item: SidebarFooterItem,
  hasBotsEnvironment = false,
): boolean {
  if (item === "fork") return isForkFeatureOn(settings, "sidebarFooterFork");
  return hasBotsEnvironment && isForkFeatureOn(settings, "botThreads");
}
