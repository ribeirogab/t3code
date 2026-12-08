import { Navigate } from "@tanstack/react-router";
import { BotIcon } from "lucide-react";

import { SidebarInset } from "~/components/ui/sidebar";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";

import { useBotFolderFilter, useBotGroups } from "./botThreads";
import { pickBotRunToOpen } from "./botThreads.logic";

export function BotsPage() {
  const groups = useBotGroups();
  const { visibleGroups } = useBotFolderFilter(groups);
  const run = pickBotRunToOpen(visibleGroups) ?? pickBotRunToOpen(groups);
  if (run !== null) {
    return (
      <Navigate
        to="/$environmentId/$threadId"
        params={{ environmentId: run.environmentId, threadId: run.id }}
        replace
      />
    );
  }
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background" />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 pb-16 text-muted-foreground">
          <BotIcon aria-hidden className="size-6" />
          <p className="text-sm">No bot threads yet</p>
        </div>
      </div>
    </SidebarInset>
  );
}
