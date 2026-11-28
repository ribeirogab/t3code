import { useMessages } from "gt-react";
import {
  BotIcon,
  CircleAlertIcon,
  CircleDashedIcon,
  ClockIcon,
  ShieldQuestionIcon,
  UnplugIcon,
  type LucideIcon,
} from "lucide-react";

import { Toggle, ToggleGroup } from "~/components/ui/toggle-group";
import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { formatRelativeTime } from "~/timestampFormat";

import {
  ALL_BOT_FOLDERS,
  NO_BOT_FOLDER,
  type BotFolderFilter,
  type BotState,
} from "./botThreads.logic";

export const BOT_STATE_VIEW: Record<
  BotState,
  { label: string; Icon: LucideIcon; className: string; dotClassName: string }
> = {
  working: {
    label: "Working",
    Icon: CircleDashedIcon,
    className: "text-info-foreground",
    dotClassName: "bg-info",
  },
  attention: {
    label: "Needs you",
    Icon: ShieldQuestionIcon,
    className: "text-warning-foreground",
    dotClassName: "bg-warning",
  },
  failed: {
    label: "Failed",
    Icon: CircleAlertIcon,
    className: "text-error-foreground",
    dotClassName: "bg-error",
  },
  idle: {
    label: "Idle",
    Icon: ClockIcon,
    className: "text-muted-foreground",
    dotClassName: "bg-success",
  },
  connecting: {
    label: "Connecting",
    Icon: UnplugIcon,
    className: "text-muted-foreground",
    dotClassName: "bg-muted-foreground/40",
  },
  reconnecting: {
    label: "Reconnecting",
    Icon: UnplugIcon,
    className: "text-muted-foreground",
    dotClassName: "bg-muted-foreground/40",
  },
  offline: {
    label: "Offline",
    Icon: UnplugIcon,
    className: "text-muted-foreground",
    dotClassName: "bg-muted-foreground/40",
  },
};

export function folderFilterLabel(filter: BotFolderFilter): string {
  if (filter === ALL_BOT_FOLDERS) return "All";
  if (filter === NO_BOT_FOLDER) return "No folder";
  return filter;
}

export function BotRelativeTime(props: { readonly at: string }) {
  const nowMinute = useNowMinute();
  const m = useMessages();
  const parts = formatRelativeTime(props.at, Date.parse(`${nowMinute}:00.000Z`), m);
  if (parts === null) return null;
  return <>{parts.suffix === null ? "now" : parts.value}</>;
}

export function BotStateLabel(props: {
  readonly state: BotState;
  readonly since?: string | null;
  readonly className?: string;
}) {
  const view = BOT_STATE_VIEW[props.state];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 font-medium tabular-nums",
        view.className,
        props.className,
      )}
    >
      <view.Icon aria-hidden className="size-3.5 shrink-0" />
      {view.label}
      {props.since ? (
        <>
          {" · "}
          <BotRelativeTime at={props.since} />
        </>
      ) : null}
    </span>
  );
}

export function BotAvatar(props: { readonly className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info-foreground",
        props.className,
      )}
    >
      <BotIcon className="size-4" />
    </span>
  );
}

export function BotFolderChips(props: {
  readonly folders: readonly string[];
  readonly filter: BotFolderFilter;
  readonly onFilterChange: (filter: BotFolderFilter) => void;
}) {
  const options = [ALL_BOT_FOLDERS, ...props.folders, NO_BOT_FOLDER];
  return (
    <ToggleGroup
      variant="default"
      aria-label="Bot folders"
      className="flex-wrap"
      value={[props.filter]}
      onValueChange={(next) => {
        const filter = next[0];
        if (typeof filter === "string") props.onFilterChange(filter);
      }}
    >
      {options.map((option) => (
        <Toggle key={option} value={option} variant="pill" size="segmented">
          {folderFilterLabel(option)}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
