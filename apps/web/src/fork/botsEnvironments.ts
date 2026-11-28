import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { enabledEnvironmentIds } from "@t3tools/client-runtime/state/connections";
import { isForkFeatureOn, type EnvironmentId, type ThreadId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { environmentCatalog } from "~/connection/catalog";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { primaryServerSettingsAtom, serverEnvironment } from "~/state/server";

export const BOTS_PAGE_PATH = "/bots";
const NO_BOTS_ENVIRONMENTS: ReadonlySet<EnvironmentId> = new Set();

function sameIds(left: ReadonlySet<EnvironmentId>, right: ReadonlySet<EnvironmentId>): boolean {
  return left.size === right.size && [...left].every((id) => right.has(id));
}

let previousBotsEnvironmentIds = NO_BOTS_ENVIRONMENTS;
export const botsEnvironmentIdsAtom = Atom.make((get): ReadonlySet<EnvironmentId> => {
  if (!isForkFeatureOn(get(primaryServerSettingsAtom).forkFeatures, "botThreads")) {
    return NO_BOTS_ENVIRONMENTS;
  }
  const ids = new Set<EnvironmentId>();
  for (const environmentId of enabledEnvironmentIds(get(environmentCatalog.catalogValueAtom))) {
    if (get(serverEnvironment.settingsValueAtom(environmentId))?.botsEnvironment === true) {
      ids.add(environmentId);
    }
  }
  if (sameIds(previousBotsEnvironmentIds, ids)) return previousBotsEnvironmentIds;
  previousBotsEnvironmentIds = ids.size === 0 ? NO_BOTS_ENVIRONMENTS : ids;
  return previousBotsEnvironmentIds;
}).pipe(Atom.withLabel("fork-bots-environment-ids"));

export const hasBotsEnvironmentAtom = Atom.make((get) => get(botsEnvironmentIdsAtom).size > 0).pipe(
  Atom.withLabel("fork-has-bots-environment"),
);

export const botsEnvironmentLabelAtom = Atom.make((get): string | null => {
  const [environmentId] = get(botsEnvironmentIdsAtom);
  if (environmentId === undefined) return null;
  return get(environmentCatalog.catalogValueAtom).entries.get(environmentId)?.target.label ?? null;
}).pipe(Atom.withLabel("fork-bots-environment-label"));

function threadRouteParts(pathname: string): [EnvironmentId, ThreadId] | null {
  const parts = pathname.replace(/\/$/, "").split("/");
  if (parts.length !== 3 || parts[0] !== "") return null;
  try {
    return [
      decodeURIComponent(parts[1]!) as EnvironmentId,
      decodeURIComponent(parts[2]!) as ThreadId,
    ];
  } catch {
    return null;
  }
}

export function botsRouteRunKey(pathname: string, ids: ReadonlySet<EnvironmentId>): string | null {
  const parts = threadRouteParts(pathname);
  if (parts === null || !ids.has(parts[0])) return null;
  return scopedThreadKey(scopeThreadRef(parts[0], parts[1]));
}

export function isBotsPagePath(
  pathname: string,
  ids: ReadonlySet<EnvironmentId> = appAtomRegistry.get(botsEnvironmentIdsAtom),
): boolean {
  return pathname === BOTS_PAGE_PATH || botsRouteRunKey(pathname, ids) !== null;
}
