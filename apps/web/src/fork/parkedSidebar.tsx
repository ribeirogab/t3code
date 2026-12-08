import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { Atom } from "effect/reactivity";
import * as Schema from "effect/Schema";

import type { SidebarListItem, SidebarSection } from "~/components/Sidebar.logic";
import { SortableSidebarMarker } from "~/components/sidebar/SidebarListMarkers";
import { CollapsibleSectionHeader } from "~/components/ui/collapsible-section-header";
import { environmentCatalog } from "~/connection/catalog";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { cn } from "~/lib/utils";
import { serverEnvironment } from "~/state/server";

import { FORK_COPY } from "./forkCopy";
import { useForkFeature } from "./forkFeatures";
import {
  parkedThreadHasOpenRequest,
  resolveParkHoverAction,
  type ParkedThreadIds,
  type ParkedThreadMenuId,
} from "./parkedThreads.logic";

export { partitionParkedThreadList } from "./parkedThreads.logic";
export { readThreadParked, runParkedThreadMenuAction } from "./parkedThreadMenu";

const PARKED_SHELF_EXPANDED_KEY = "t3code:sidebar:parked-expanded";

const parkedThreadIdsAtom = Atom.make((get): ParkedThreadIds => {
  const parkedThreadIds = new Map<EnvironmentId, ReadonlySet<ThreadId>>();
  for (const environmentId of get(environmentCatalog.catalogValueAtom).entries.keys()) {
    const settings = get(serverEnvironment.settingsValueAtom(environmentId));
    if (settings) parkedThreadIds.set(environmentId, new Set(settings.parkedThreadIds));
  }
  return parkedThreadIds;
}).pipe(Atom.withLabel("fork-parked-thread-ids"));

const parkedThreadKeysAtom = Atom.make((get) => {
  const keys = new Set<string>();
  for (const [environmentId, threadIds] of get(parkedThreadIdsAtom)) {
    for (const threadId of threadIds) {
      keys.add(scopedThreadKey(scopeThreadRef(environmentId, threadId)));
    }
  }
  return keys;
}).pipe(Atom.withLabel("fork-parked-thread-keys"));

const threadKeyOf = (thread: Pick<EnvironmentThreadShell, "environmentId" | "id">) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));

export function useThreadKeys(): ReadonlySet<string> | null {
  const enabled = useForkFeature("parkedThreads");
  const keys = useAtomValue(parkedThreadKeysAtom);
  return enabled ? keys : null;
}

function useParkedThreadIds(): ParkedThreadIds | null {
  const enabled = useForkFeature("parkedThreads");
  const parkedThreadIds = useAtomValue(parkedThreadIdsAtom);
  return enabled ? parkedThreadIds : null;
}

type ParkedRowProps = {
  readonly parkAction: ParkedThreadMenuId | null;
  readonly navigationParent?: string;
  readonly settlementSupported?: boolean;
};

export function useShelf(
  partition: {
    readonly parkedThreads: readonly EnvironmentThreadShell[];
    readonly workingThreads: readonly EnvironmentThreadShell[];
    readonly snoozedThreads: readonly EnvironmentThreadShell[];
  },
  routeThreadKey: string | null,
) {
  const parkedThreadIds = useParkedThreadIds();
  const [expanded, setExpanded] = useLocalStorage(PARKED_SHELF_EXPANDED_KEY, false, Schema.Boolean);
  const threads = partition.parkedThreads;
  const routeThread = threads.find((thread) => threadKeyOf(thread) === routeThreadKey);
  const visibleThreads = expanded ? threads : routeThread === undefined ? [] : [routeThread];
  const listItems: SidebarListItem[] =
    threads.length === 0
      ? []
      : [
          { kind: "marker", marker: "parked-header" },
          ...visibleThreads.map((thread): SidebarListItem => ({
            kind: "thread",
            key: threadKeyOf(thread),
            section: "parked",
          })),
        ];
  return {
    threads,
    visibleThreads,
    listItems,
    expanded,
    toggle: () => setExpanded((value) => !value),
    attention: threads.some(parkedThreadHasOpenRequest),
    isFirstShelf: partition.workingThreads.length + partition.snoozedThreads.length === 0,
    rowProps: (thread: EnvironmentThreadShell, section: SidebarSection): ParkedRowProps => {
      const parkAction = resolveParkHoverAction(thread, parkedThreadIds);
      return section === "parked"
        ? { parkAction, navigationParent: "shelf:parked", settlementSupported: false }
        : { parkAction };
    },
  };
}

export function ShelfHeader({ shelf }: { shelf: ReturnType<typeof useShelf> }) {
  return (
    <SortableSidebarMarker
      marker="parked-header"
      data-testid="sidebar-parked-header"
      className={cn("relative mx-0.5 h-8", shelf.isFirstShelf && "mt-auto")}
    >
      <CollapsibleSectionHeader
        data-sidebar-row="shelf:parked"
        onClick={shelf.toggle}
        expanded={shelf.expanded}
        tone="muted"
        data-testid="sidebar-parked-shelf-toggle"
        accessory={
          <>
            {shelf.attention ? (
              <span
                role="img"
                aria-label={FORK_COPY.needsAttention}
                className="size-1.5 shrink-0 rounded-full bg-warning"
              />
            ) : null}
            <span className="font-normal tabular-nums">{shelf.threads.length}</span>
          </>
        }
      >
        {FORK_COPY.parked}
      </CollapsibleSectionHeader>
    </SortableSidebarMarker>
  );
}
