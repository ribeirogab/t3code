import { BotIcon, ChevronRightIcon } from "lucide-react";

import { SidebarInset } from "~/components/ui/sidebar";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";

import {
  useBotFolderFilter,
  useBotGroups,
  useBotsEnvironmentLabel,
  useOpenBotRun,
  type BotThread,
} from "./botThreads";
import {
  ALL_BOT_FOLDERS,
  botOverviewCounts,
  latestBotRun,
  recentBotRuns,
  resolveBotRowDetail,
  resolveBotState,
  type BotGroup,
  type BotState,
} from "./botThreads.logic";
import {
  BOT_STATE_VIEW,
  BotAvatar,
  BotRelativeTime,
  BotStateLabel,
  folderFilterLabel,
} from "./botUi";

const RECENT_RUN_DOTS = 8;

function stateSince(run: BotThread, state: BotState): string | null {
  if (state === "working") return run.runtime?.activityStartedAt ?? run.updatedAt;
  if (state === "failed") return run.latestRun?.completedAt ?? run.updatedAt;
  return null;
}

function Stat(props: {
  readonly label: string;
  readonly value: number;
  readonly className?: string | undefined;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-muted/40 px-4 py-3">
      <span className="text-xs text-muted-foreground">{props.label}</span>
      <span className={cn("text-2xl font-semibold tabular-nums", props.className)}>
        {props.value}
      </span>
    </div>
  );
}

function BotOverviewRow(props: {
  readonly group: BotGroup<BotThread>;
  readonly showFolder: boolean;
  readonly onOpen: () => void;
}) {
  const run = latestBotRun(props.group);
  const state = resolveBotState(run);
  const detail = resolveBotRowDetail(run, state);
  return (
    <button
      type="button"
      data-testid="bot-overview-row"
      onClick={props.onOpen}
      className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <BotAvatar />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium">{props.group.name}</span>
          {props.showFolder && props.group.folder !== null ? (
            <span className="shrink-0 rounded-md bg-muted/60 px-1.5 text-xs text-muted-foreground">
              {props.group.folder}
            </span>
          ) : null}
          <BotStateLabel state={state} since={stateSince(run, state)} className="text-xs" />
        </span>
        <span
          className={cn(
            "truncate text-xs",
            detail.kind === "error" ? "text-error-foreground" : "text-muted-foreground",
          )}
        >
          {detail.text}
          {detail.kind === "task" && state === "idle" ? (
            <>
              {" · "}
              <BotRelativeTime at={detail.at} />
            </>
          ) : null}
        </span>
      </span>
      <span aria-hidden className="flex shrink-0 items-center gap-1">
        {recentBotRuns(props.group, RECENT_RUN_DOTS).map((recent) => (
          <span
            key={recent.key}
            className={cn("size-1.5 rounded-full", BOT_STATE_VIEW[recent.state].dotClassName)}
          />
        ))}
      </span>
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

export function BotsPage() {
  const groups = useBotGroups();
  const label = useBotsEnvironmentLabel();
  const { filter, visibleGroups } = useBotFolderFilter(groups);
  const openRun = useOpenBotRun();
  const nowMinute = useNowMinute();
  const counts = botOverviewCounts(visibleGroups, Date.parse(`${nowMinute}:00.000Z`));
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          <WorkspaceBreadcrumb ariaLabel="Bots breadcrumb">
            <WorkspaceBreadcrumbItem current>
              <span className="flex min-w-0 items-center gap-2">
                <BotIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <h1 className="truncate">Bots</h1>
                {label ? <span className="truncate text-muted-foreground">{label}</span> : null}
                {filter === ALL_BOT_FOLDERS ? null : (
                  <span className="shrink-0 rounded-md bg-muted/60 px-2 text-muted-foreground">
                    {folderFilterLabel(filter)}
                  </span>
                )}
              </span>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer className="min-h-full">
            <section
              aria-label="Bots overview"
              className="flex w-full flex-col gap-4 rounded-2xl border border-border bg-card p-4"
            >
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat
                  label="Working"
                  value={counts.working}
                  className={counts.working > 0 ? "text-info-foreground" : undefined}
                />
                <Stat
                  label="Failed"
                  value={counts.failed}
                  className={counts.failed > 0 ? "text-error-foreground" : undefined}
                />
                <Stat label="Idle" value={counts.idle} />
                <Stat label="Runs this week" value={counts.runsThisWeek} />
              </div>
              {visibleGroups.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  {groups.length === 0
                    ? "No bot threads yet"
                    : `No bots in ${folderFilterLabel(filter)}`}
                </p>
              ) : (
                <div className="flex flex-col">
                  {visibleGroups.map((group) => (
                    <BotOverviewRow
                      key={group.key}
                      group={group}
                      showFolder={filter === ALL_BOT_FOLDERS}
                      onOpen={() => void openRun(latestBotRun(group))}
                    />
                  ))}
                </div>
              )}
            </section>
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}
