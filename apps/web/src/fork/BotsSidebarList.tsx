import { ArrowLeftIcon, ChevronDownIcon, ChevronsUpDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useNavigateToMainApp } from "~/components/sidebar/mainAppLocation";
import { Button } from "~/components/ui/button";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuSeparator,
  MenuTrigger,
} from "~/components/ui/menu";
import { cn } from "~/lib/utils";

import {
  useBotFolderFilter,
  useBotGroups,
  useBotsPage,
  useCollapsedBotFolders,
  useOpenBotRun,
  type BotThread,
} from "./botThreads";
import {
  ALL_BOT_FOLDERS,
  botFolderLabel,
  botRunKey,
  botRunSince,
  countBotStates,
  filterBotGroups,
  latestBotRun,
  pickBotRunToOpen,
  resolveBotRowDetail,
  resolveBotState,
  sectionBotGroups,
  type BotFolderFilter,
  type BotGroup,
} from "./botThreads.logic";
import { BotRelativeTime, BotStateCountsLabel, BotStateGlyph } from "./botUi";

function BotSidebarRow(props: {
  readonly group: BotGroup<BotThread>;
  readonly active: boolean;
  readonly onOpen: () => void;
}) {
  const run = latestBotRun(props.group);
  const state = resolveBotState(run);
  const detail = resolveBotRowDetail(run, state);
  return (
    <button
      type="button"
      data-testid="bot-sidebar-row"
      aria-current={props.active ? "page" : undefined}
      onClick={props.onOpen}
      className={cn(
        "col-span-full grid h-8 cursor-pointer grid-cols-subgrid items-center rounded-md text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        props.active
          ? "bg-sidebar-row-active light:ring-1 light:ring-inset light:ring-sidebar-border/70"
          : "hover:bg-sidebar-row-hover",
      )}
    >
      <span className="flex justify-end">
        {state === "idle" ? null : <BotStateGlyph state={state} />}
      </span>
      <span className="truncate text-sm font-medium text-sidebar-foreground">
        {props.group.name}
      </span>
      <span
        className={cn(
          "truncate text-xs",
          detail.kind === "error"
            ? "text-error-foreground"
            : props.active
              ? "text-secondary-label"
              : "text-sidebar-muted-foreground",
        )}
      >
        {detail.text}
      </span>
      <span className="pr-2.5 text-right text-xs text-sidebar-muted-foreground tabular-nums">
        <BotRelativeTime at={botRunSince(run, state)} />
      </span>
    </button>
  );
}

function BotSection(props: {
  readonly folder: string;
  readonly groups: readonly BotGroup<BotThread>[];
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly renderRow: (group: BotGroup<BotThread>) => ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        aria-expanded={props.open}
        onClick={props.onToggle}
        className="group/section col-span-full mt-3.5 flex h-7 cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-xs font-medium text-sidebar-muted-foreground outline-none select-none first:mt-0 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="truncate">{botFolderLabel(props.folder)}</span>
        {props.open ? null : (
          <BotStateCountsLabel counts={countBotStates(props.groups)} total={props.groups.length} />
        )}
        <span className="flex-1" />
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-3.5 shrink-0 transition-[opacity,rotate] duration-150",
            props.open
              ? "opacity-0 group-hover/section:opacity-100 group-focus-visible/section:opacity-100"
              : "-rotate-90",
          )}
        />
      </button>
      {props.open ? props.groups.map(props.renderRow) : null}
    </>
  );
}

function BotFolderMenu(props: {
  readonly groups: readonly BotGroup<BotThread>[];
  readonly filter: BotFolderFilter;
  readonly onFilterChange: (filter: BotFolderFilter) => void;
}) {
  const sections = sectionBotGroups(props.groups);
  const option = (value: string, groups: readonly BotGroup<BotThread>[]) => (
    <MenuRadioItem key={value} value={value} closeOnClick>
      <span className="flex min-w-0 items-center gap-2">
        <span className="flex w-3.5 shrink-0">
          <MenuRadioItemIndicator />
        </span>
        <span className="min-w-0 flex-1 truncate">{botFolderLabel(value)}</span>
        <BotStateCountsLabel counts={countBotStates(groups)} total={groups.length} />
      </span>
    </MenuRadioItem>
  );
  return (
    <Menu>
      <MenuTrigger render={<Button variant="ghost-muted" size="sm" className="-ml-1 min-w-0" />}>
        <span
          className={cn(
            "truncate",
            props.filter !== ALL_BOT_FOLDERS && "font-semibold text-sidebar-foreground",
          )}
        >
          {botFolderLabel(props.filter)}
        </span>
        <ChevronsUpDownIcon aria-hidden className="size-3" />
      </MenuTrigger>
      <MenuPopup align="start" className="min-w-64">
        <MenuRadioGroup
          aria-label="Environments"
          value={props.filter}
          onValueChange={(next: string) => props.onFilterChange(next)}
        >
          {option(ALL_BOT_FOLDERS, props.groups)}
          <MenuSeparator />
          {sections.map((section) => option(section.folder, section.groups))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

export function BotsSidebarList() {
  const groups = useBotGroups();
  const { runKey } = useBotsPage();
  const { filter, visibleGroups, setFilter } = useBotFolderFilter(groups);
  const { collapsed, toggle } = useCollapsedBotFolders();
  const openRun = useOpenBotRun();
  const navigateToMainApp = useNavigateToMainApp();
  const activeGroup =
    runKey === null
      ? null
      : (groups.find((group) => group.runs.some((run) => botRunKey(run) === runKey)) ?? null);
  const changeFilter = (next: BotFolderFilter) => {
    setFilter(next);
    const scoped = filterBotGroups(groups, next);
    if (activeGroup !== null && scoped.includes(activeGroup)) return;
    const run = pickBotRunToOpen(scoped);
    if (run !== null) void openRun(run);
  };
  const renderRow = (group: BotGroup<BotThread>) => (
    <BotSidebarRow
      key={group.key}
      group={group}
      active={group === activeGroup}
      onOpen={() => void openRun(latestBotRun(group))}
    />
  );
  return (
    <div
      className="flex w-full min-w-0 flex-1 flex-col px-(--sidebar-content-inset) pb-(--sidebar-content-inset)"
      data-testid="bots-sidebar-list"
    >
      <div className="mb-1.5 flex h-9 min-w-0 items-center gap-1.5 px-0.5">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Back to threads"
          onClick={() => void navigateToMainApp()}
        >
          <ArrowLeftIcon />
        </Button>
        <h2 className="shrink-0 text-sm font-semibold text-sidebar-foreground">Bots</h2>
        {groups.length === 0 ? null : (
          <>
            <span aria-hidden className="text-sidebar-muted-foreground/60">
              /
            </span>
            <BotFolderMenu groups={groups} filter={filter} onFilterChange={changeFilter} />
          </>
        )}
      </div>
      {groups.length === 0 ? (
        <p className="px-2 py-6 text-center text-xs text-sidebar-muted-foreground">
          No bot threads yet
        </p>
      ) : (
        <nav
          aria-label="Bots"
          className="grid grid-cols-[1.625rem_fit-content(34%)_minmax(0,1fr)_auto] content-start gap-x-2"
        >
          {filter === ALL_BOT_FOLDERS
            ? sectionBotGroups(visibleGroups).map((section) => (
                <BotSection
                  key={section.folder}
                  folder={section.folder}
                  groups={section.groups}
                  open={!collapsed.has(section.folder)}
                  onToggle={() => toggle(section.folder)}
                  renderRow={renderRow}
                />
              ))
            : visibleGroups.map(renderRow)}
        </nav>
      )}
    </div>
  );
}
