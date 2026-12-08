import { toServerClock } from "@t3tools/client-runtime/clock";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { isListedThreadLineage } from "@t3tools/contracts/orchestrationV2";
import { ChevronDownIcon, SquareIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItemDetail,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "~/components/ui/menu";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
  WorkspaceBreadcrumbText,
} from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { tickTextContent } from "~/lib/tickTextContent";
import { cn } from "~/lib/utils";
import { useThreadShell } from "~/state/entities";

import { useBotGroups, useBotsEnvironmentIds, useOpenBotRun, type BotThread } from "./botThreads";
import {
  botRunKey,
  botRunSince,
  botRunStatusText,
  findBotRunPosition,
  parseBotTitle,
  resolveBotState,
  type BotRunPosition,
  type BotState,
} from "./botThreads.logic";
import { BOT_STATE_VIEW, BotRelativeTime, BotStateGlyph } from "./botUi";

export interface BotWatch {
  readonly run: BotThread;
  readonly name: string;
  readonly folder: string | null;
  readonly task: string;
  readonly state: BotState;
  readonly awaitingAnswer: boolean;
  readonly position: BotRunPosition<BotThread> | null;
}

export function useBotWatch(ref: ScopedThreadRef): BotWatch | null {
  const ids = useBotsEnvironmentIds();
  const groups = useBotGroups();
  const run = useThreadShell(ids.has(ref.environmentId) ? ref : null);
  if (run === null || !isListedThreadLineage(run.lineage)) return null;
  const position = findBotRunPosition(groups, botRunKey(run));
  const title = parseBotTitle(run.title);
  return {
    run,
    name: position?.group.name ?? title.bot,
    folder: position?.group.folder ?? title.folder,
    task: title.task,
    state: resolveBotState(run),
    awaitingAnswer: run.hasPendingApprovals || run.hasPendingUserInput,
    position,
  };
}

function BotRunMenu(props: { readonly position: BotRunPosition<BotThread> }) {
  const openRun = useOpenBotRun();
  const { group, number } = props.position;
  const runs = group.runs.toReversed();
  return (
    <Menu>
      <MenuTrigger render={<Button variant="ghost-muted" size="sm" />}>
        <span className="tabular-nums">{`Run ${number} of ${group.runs.length}`}</span>
        <ChevronDownIcon aria-hidden className="size-3.5" />
      </MenuTrigger>
      <MenuPopup align="end" className="w-[26rem]">
        <MenuGroup>
          <MenuGroupLabel>Runs</MenuGroupLabel>
          <MenuRadioGroup
            aria-label="Runs"
            value={botRunKey(group.runs[number - 1]!)}
            onValueChange={(key: string) => {
              const run = runs.find((candidate) => botRunKey(candidate) === key);
              if (run) void openRun(run);
            }}
          >
            {runs.map((run) => {
              const state = resolveBotState(run);
              return (
                <MenuRadioItem key={botRunKey(run)} value={botRunKey(run)} closeOnClick>
                  <span className="flex min-w-0 items-center gap-2">
                    <BotStateGlyph state={state} />
                    <span className="min-w-0 flex-1 truncate">{parseBotTitle(run.title).task}</span>
                    <MenuItemDetail>
                      <BotRelativeTime at={botRunSince(run, state)} />
                    </MenuItemDetail>
                  </span>
                </MenuRadioItem>
              );
            })}
          </MenuRadioGroup>
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}

export function BotRunHeader(props: {
  readonly watch: BotWatch;
  readonly canStop: boolean;
  readonly onStop: () => void;
}) {
  const { watch } = props;
  return (
    <WorkspacePageHeader data-chat-header electron={isElectron} className="relative bg-background">
      <WorkspaceBreadcrumb ariaLabel="Bot run breadcrumb" className="flex-1">
        {watch.folder === null ? null : (
          <>
            <WorkspaceBreadcrumbItem>
              <WorkspaceBreadcrumbText>{watch.folder}</WorkspaceBreadcrumbText>
            </WorkspaceBreadcrumbItem>
            <WorkspaceBreadcrumbSeparator />
          </>
        )}
        <WorkspaceBreadcrumbItem current>
          <h1 className="min-w-0 truncate">{watch.name}</h1>
        </WorkspaceBreadcrumbItem>
      </WorkspaceBreadcrumb>
      {watch.position !== null && watch.position.group.runs.length > 1 ? (
        <BotRunMenu position={watch.position} />
      ) : null}
      {props.canStop ? (
        <Button size="sm" variant="outline" onClick={props.onStop}>
          <SquareIcon className="size-3 fill-current" />
          Stop
        </Button>
      ) : null}
    </WorkspacePageHeader>
  );
}

export function BotRunLead(props: { readonly watch: BotWatch }) {
  const { run, state, task } = props.watch;
  const view = BOT_STATE_VIEW[state];
  const statusText = (nowMs: number) =>
    botRunStatusText(run, state, toServerClock(run.environmentId, nowMs)) ?? view.label;
  return (
    <div className="messages-timeline-row-frame">
      <header className="chat-content-lane mb-4 border-b border-border/60 pt-5 pb-4">
        <h2 className="text-xl leading-snug font-semibold tracking-tight text-balance text-foreground">
          {task}
        </h2>
        <p className={cn("mt-2.5 flex items-center gap-1.5 text-sm", view.className)}>
          <BotStateGlyph state={state} />
          <span ref={tickTextContent(statusText, true)} className="tabular-nums" />
        </p>
      </header>
    </div>
  );
}
