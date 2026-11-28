import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../test/render";
import { BotWatchBar, useBotWatch } from "./BotWatchBar";
import { groupBotRuns, type BotRun } from "./botThreads.logic";

const environmentId = EnvironmentId.make("bots");

function run(id: string, createdAt: string, overrides: Partial<BotRun> = {}) {
  return {
    environmentId,
    id: ThreadId.make(id),
    title: `gabriel/Scout: run ${id}`,
    createdAt,
    updatedAt: createdAt,
    runtime: null,
    latestRun: null,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    blockedOnThreadWait: false,
    connectionPhase: "connected",
    pendingBackgroundTasks: [],
    hasActionableProposedPlan: false,
    interactionMode: "default",
    lineage: { rootThreadId: ThreadId.make(id), parentThreadId: null, relationshipToParent: null },
    ...overrides,
  } as BotRun;
}

const runs = [
  run("s1", "2026-11-20T10:00:00.000Z"),
  run("s2", "2026-11-21T10:00:00.000Z", {
    runtime: { status: "running" } as BotRun["runtime"],
  }),
  run("s3", "2026-11-22T10:00:00.000Z"),
];

const state = vi.hoisted(() => ({
  openRun: vi.fn(),
  shell: null as unknown,
  groups: [] as unknown[],
}));

vi.mock("./botThreads", () => ({
  useOpenBotRun: () => state.openRun,
  useBotsEnvironmentIds: () => new Set(["bots"]),
  useBotGroups: () => state.groups,
  useBotsEnvironmentLabel: () => "homelab-bots",
}));
vi.mock("../state/entities", () => ({
  useThreadShell: () => state.shell,
}));

function WatchProbe() {
  const watch = useBotWatch(scopeThreadRef(environmentId, ThreadId.make("s2")));
  return watch === null ? (
    <span>composer</span>
  ) : (
    <BotWatchBar watch={watch} canStop={false} onStop={() => {}} />
  );
}

describe("BotWatchBar", () => {
  it("shows the bot, its status and the run position, and Stop calls the interrupt", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = runs[1];
    const onStop = vi.fn();
    await using screen = await render(<BarFor canStop onStop={onStop} />);
    await expect.element(screen.getByText("Scout")).toBeVisible();
    await expect.element(screen.getByText("Working")).toBeVisible();
    await expect.element(screen.getByText("Run 2 of 3")).toBeVisible();
    await expect.element(screen.getByText("homelab-bots · read only")).toBeVisible();
    await screen.getByRole("button", { name: "Stop" }).click();
    expect(onStop).toHaveBeenCalledOnce();
  });

  it("opens the neighbor runs of the same bot", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = runs[1];
    state.openRun.mockClear();
    await using screen = await render(<BarFor canStop={false} onStop={() => {}} />);
    await screen.getByRole("button", { name: "Previous run" }).click();
    await screen.getByRole("button", { name: "Next run" }).click();
    expect(state.openRun.mock.calls.map(([target]) => target.id)).toEqual(["s1", "s3"]);
  });

  it("hides Stop when the run cannot be stopped", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = runs[1];
    await using screen = await render(<BarFor canStop={false} onStop={() => {}} />);
    await expect.element(screen.getByText("Run 2 of 3")).toBeVisible();
    expect(screen.container.textContent).not.toContain("Stop");
  });

  it("gives the composer back while the run waits for an approval", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = { ...runs[1], hasPendingApprovals: true };
    await using screen = await render(<WatchProbe />);
    await expect.element(screen.getByText("composer")).toBeVisible();
  });

  it("gives the composer back while the run waits for an answer", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = { ...runs[1], hasPendingUserInput: true };
    await using screen = await render(<WatchProbe />);
    await expect.element(screen.getByText("composer")).toBeVisible();
  });

  it("leaves threads of other environments with the composer", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = null;
    await using screen = await render(<WatchProbe />);
    await expect.element(screen.getByText("composer")).toBeVisible();
  });
});

function BarFor(props: { readonly canStop: boolean; readonly onStop: () => void }) {
  const watch = useBotWatch(scopeThreadRef(environmentId, ThreadId.make("s2")));
  return watch === null ? null : (
    <BotWatchBar watch={watch} canStop={props.canStop} onStop={props.onStop} />
  );
}
