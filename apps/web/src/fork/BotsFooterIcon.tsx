import { BotIcon } from "lucide-react";

import { cn } from "~/lib/utils";

import { useBotsFooterDot } from "./botThreads";

const DOT_CLASS_NAME = {
  attention: "bg-warning",
  failed: "bg-error",
  working: "bg-info",
} as const;

const DOT_LABEL = {
  attention: "A bot needs you",
  failed: "A bot run failed",
  working: "A bot is working",
} as const;

export function BotsFooterIcon() {
  const dot = useBotsFooterDot();
  return (
    <span className="relative inline-flex">
      <BotIcon />
      {dot ? (
        <span
          data-testid="bots-footer-dot"
          className={cn(
            "absolute -top-0.5 -right-0.5 size-1.5 rounded-full ring-2 ring-sidebar",
            DOT_CLASS_NAME[dot],
          )}
        >
          <span className="sr-only">{DOT_LABEL[dot]}</span>
        </span>
      ) : null}
    </span>
  );
}
