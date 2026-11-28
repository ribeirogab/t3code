import { isListedThreadLineage, type ScopedThreadRef } from "@t3tools/contracts";
import { ChevronLeftIcon, ChevronRightIcon, SquareIcon } from "lucide-react";

import {
  ReadOnlyComposerBar,
  ReadOnlyComposerLead,
  ReadOnlyComposerStatus,
} from "~/components/chat/ReadOnlyComposerBar";
import { Button } from "~/components/ui/button";
import { useThreadShell } from "~/state/entities";

import {
  useBotGroups,
  useBotsEnvironmentIds,
  useBotsEnvironmentLabel,
  useOpenBotRun,
  type BotThread,
} from "./botThreads";
import {
  botRunKey,
  findBotRunPosition,
  parseBotTitle,
  resolveBotState,
  type BotRunPosition,
  type BotState,
} from "./botThreads.logic";
import { BotAvatar, BotStateLabel } from "./botUi";

export interface BotWatch {
  readonly name: string;
  readonly state: BotState;
  readonly environmentLabel: string | null;
  readonly position: BotRunPosition<BotThread> | null;
}

export function useBotWatch(ref: ScopedThreadRef): BotWatch | null {
  const ids = useBotsEnvironmentIds();
  const groups = useBotGroups();
  const environmentLabel = useBotsEnvironmentLabel();
  const shell = useThreadShell(ids.has(ref.environmentId) ? ref : null);
  if (shell === null || !isListedThreadLineage(shell.lineage)) return null;
  if (shell.hasPendingApprovals || shell.hasPendingUserInput) return null;
  const position = findBotRunPosition(groups, botRunKey(shell));
  return {
    name: position?.group.name ?? parseBotTitle(shell.title).bot,
    state: resolveBotState(shell),
    environmentLabel,
    position,
  };
}

export function BotWatchBar(props: {
  readonly watch: BotWatch;
  readonly canStop: boolean;
  readonly onStop: () => void;
}) {
  const { watch } = props;
  const openRun = useOpenBotRun();
  const position = watch.position;
  return (
    <ReadOnlyComposerBar
      actions={
        <>
          {position ? (
            <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground tabular-nums">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Previous run"
                disabled={position.previous === null}
                onClick={() => position.previous && void openRun(position.previous)}
              >
                <ChevronLeftIcon />
              </Button>
              <span>{`Run ${position.number} of ${position.total}`}</span>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Next run"
                disabled={position.next === null}
                onClick={() => position.next && void openRun(position.next)}
              >
                <ChevronRightIcon />
              </Button>
            </span>
          ) : null}
          {props.canStop ? (
            <Button size="sm" variant="outline" onClick={props.onStop}>
              <SquareIcon className="size-3 fill-current" />
              Stop
            </Button>
          ) : null}
        </>
      }
    >
      <ReadOnlyComposerLead>
        <BotAvatar className="size-6 rounded-md" />
        <span className="min-w-0 truncate font-medium text-foreground">{watch.name}</span>
        <BotStateLabel state={watch.state} className="text-xs" />
      </ReadOnlyComposerLead>
      <ReadOnlyComposerStatus>
        {watch.environmentLabel ? `${watch.environmentLabel} · read only` : "Read only"}
      </ReadOnlyComposerStatus>
    </ReadOnlyComposerBar>
  );
}
