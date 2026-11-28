import { BotIcon } from "lucide-react";

import { SidebarGroup } from "~/components/ui/sidebar";
import { cn } from "~/lib/utils";

import {
  useBotFolderFilter,
  useBotGroups,
  useBotsEnvironmentLabel,
  useBotsPage,
  useOpenBotRun,
  type BotThread,
} from "./botThreads";
import {
  ALL_BOT_FOLDERS,
  botRunKey,
  latestBotRun,
  resolveBotRowDetail,
  resolveBotState,
  type BotGroup,
} from "./botThreads.logic";
import { BotFolderChips, BotRelativeTime, BotStateLabel, folderFilterLabel } from "./botUi";

function BotSidebarRow(props: {
  readonly group: BotGroup<BotThread>;
  readonly active: boolean;
  readonly showFolder: boolean;
  readonly onOpen: () => void;
}) {
  const run = latestBotRun(props.group);
  const state = resolveBotState(run);
  const detail = resolveBotRowDetail(run, state);
  return (
    <li className="list-none">
      <button
        type="button"
        data-testid="bot-sidebar-row"
        aria-current={props.active ? "page" : undefined}
        onClick={props.onOpen}
        className={cn(
          "w-full cursor-pointer rounded-md px-(--sidebar-row-content-inset) py-(--sidebar-content-inset) text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          props.active
            ? "bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70"
            : "text-sidebar-foreground hover:bg-sidebar-row-hover",
        )}
      >
        <span className="flex h-5 min-w-0 items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{props.group.name}</span>
          {state === "idle" && detail.kind === "task" ? (
            <span className="shrink-0 text-xs text-secondary-label tabular-nums">
              <BotRelativeTime at={detail.at} />
            </span>
          ) : (
            <BotStateLabel state={state} className="text-xs" />
          )}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-secondary-label">
          <BotIcon aria-hidden className="size-3.5 shrink-0 text-info-foreground" />
          <span
            className={cn("min-w-0 truncate", detail.kind === "error" && "text-error-foreground")}
          >
            {props.showFolder && props.group.folder !== null ? `${props.group.folder} · ` : null}
            {detail.text}
          </span>
        </span>
      </button>
    </li>
  );
}

export function BotsSidebarList() {
  const groups = useBotGroups();
  const label = useBotsEnvironmentLabel();
  const { runKey } = useBotsPage();
  const { filter, folders, visibleGroups, setFilter } = useBotFolderFilter(groups);
  const openRun = useOpenBotRun();
  return (
    <SidebarGroup className="flex-1" data-testid="bots-sidebar-list">
      <div className="flex h-8 items-center gap-2 px-(--sidebar-row-content-inset) text-xs font-medium text-sidebar-muted-foreground">
        <span>Bots</span>
        <span className="flex-1" />
        {label ? <span className="truncate font-normal">{label}</span> : null}
      </div>
      <div className="px-(--sidebar-row-content-inset) pb-2">
        <BotFolderChips folders={folders} filter={filter} onFilterChange={setFilter} />
      </div>
      {visibleGroups.length === 0 ? (
        <p className="px-2 py-6 text-center text-xs text-sidebar-muted-foreground">
          {groups.length === 0 ? "No bot threads yet" : `No bots in ${folderFilterLabel(filter)}`}
        </p>
      ) : (
        <ul className="flex flex-col gap-px">
          {visibleGroups.map((group) => (
            <BotSidebarRow
              key={group.key}
              group={group}
              active={runKey !== null && group.runs.some((run) => botRunKey(run) === runKey)}
              showFolder={filter === ALL_BOT_FOLDERS}
              onOpen={() => void openRun(latestBotRun(group))}
            />
          ))}
        </ul>
      )}
    </SidebarGroup>
  );
}
