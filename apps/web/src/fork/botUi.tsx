import { useMessages } from "gt-react";
import {
  CheckIcon,
  CircleAlertIcon,
  CircleDashedIcon,
  ShieldQuestionIcon,
  UnplugIcon,
  type LucideIcon,
} from "lucide-react";

import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { formatRelativeTime } from "~/timestampFormat";

import type { BotState, BotStateCounts } from "./botThreads.logic";

export const BOT_STATE_VIEW: Record<
  BotState,
  { readonly label: string; readonly Icon: LucideIcon; readonly className: string }
> = {
  working: { label: "Working", Icon: CircleDashedIcon, className: "text-info-foreground" },
  attention: { label: "Needs you", Icon: ShieldQuestionIcon, className: "text-warning-foreground" },
  failed: { label: "Failed", Icon: CircleAlertIcon, className: "text-error-foreground" },
  idle: { label: "Finished", Icon: CheckIcon, className: "text-muted-foreground" },
  connecting: { label: "Connecting", Icon: UnplugIcon, className: "text-muted-foreground" },
  reconnecting: { label: "Reconnecting", Icon: UnplugIcon, className: "text-muted-foreground" },
  offline: { label: "Offline", Icon: UnplugIcon, className: "text-muted-foreground" },
};

export function BotRelativeTime(props: { readonly at: string }) {
  const nowMinute = useNowMinute();
  const m = useMessages();
  const parts = formatRelativeTime(props.at, Date.parse(`${nowMinute}:00.000Z`), m);
  if (parts === null) return null;
  return <>{parts.suffix === null ? "now" : parts.value}</>;
}

export function BotStateGlyph(props: { readonly state: BotState; readonly className?: string }) {
  const view = BOT_STATE_VIEW[props.state];
  return (
    <view.Icon
      aria-label={view.label}
      className={cn("size-3.5 shrink-0", view.className, props.className)}
    />
  );
}

const COUNTED_STATES = ["attention", "working", "failed"] as const;

export function BotStateCountsLabel(props: {
  readonly counts: BotStateCounts;
  readonly total: number;
  readonly className?: string;
}) {
  return (
    <span className={cn("flex shrink-0 items-center gap-2 tabular-nums", props.className)}>
      {COUNTED_STATES.filter((state) => props.counts[state] > 0).map((state) => (
        <span
          key={state}
          className={cn("flex items-center gap-0.5 text-2xs", BOT_STATE_VIEW[state].className)}
        >
          <BotStateGlyph state={state} className="size-3" />
          {props.counts[state]}
        </span>
      ))}
      <span className="text-xs font-normal text-muted-foreground/70">{props.total}</span>
    </span>
  );
}
