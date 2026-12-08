import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../../test/render";
import { BotRunHeader, BotRunLead, useBotWatch } from "./BotRunView";
import { groupBotRuns, type BotRun } from "./botThreads.logic";

const environmentId = EnvironmentId.make("bots");

function run(id: string, task: string, createdAt: string, overrides: Partial<BotRun> = {}) {
  return {
    environmentId,
    id: ThreadId.make(id),
    title: `personal/Scout: ${task}`,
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
  run("s1", "first sweep", "2026-11-20T10:00:00.000Z"),
  run("s2", "check the inbox", "2026-11-21T10:00:00.000Z", {
    runtime: { status: "running" } as BotRun["runtime"],
    latestRun: { status: "running", startedAt: "2026-11-21T10:00:00.000Z" } as BotRun["latestRun"],
  }),
  run("s3", "third sweep", "2026-11-22T10:00:00.000Z"),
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
}));
vi.mock("../state/entities", () => ({
  useThreadShell: () => state.shell,
}));

function RunView(props: { readonly canStop?: boolean; readonly onStop?: () => void }) {
  const watch = useBotWatch(scopeThreadRef(environmentId, ThreadId.make("s2")));
  if (watch === null) return <span>composer</span>;
  return (
    <>
      <BotRunHeader
        watch={watch}
        canStop={props.canStop ?? false}
        onStop={props.onStop ?? (() => {})}
      />
      <BotRunLead watch={watch} />
      {watch.awaitingAnswer ? <span>composer</span> : null}
    </>
  );
}

describe("BotRunView", () => {
  it("names the environment and the bot, and leads with the task and its status", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = runs[1];
    await using screen = await render(<RunView />);
    await expect.element(screen.getByRole("heading", { name: "Scout" })).toBeVisible();
    await expect.element(screen.getByText("personal")).toBeVisible();
    await expect.element(screen.getByRole("heading", { name: "check the inbox" })).toBeVisible();
    await expect.element(screen.getByText(/^Working for /)).toBeVisible();
    expect(screen.container.textContent).not.toContain("composer");
  });

  it("lists the runs newest first and opens the one chosen", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = runs[1];
    state.openRun.mockClear();
    await using screen = await render(<RunView />);
    await screen.getByRole("button", { name: "Run 2 of 3" }).click();
    await expect.element(page.getByRole("menuitemradio", { name: /first sweep/ })).toBeVisible();
    const tasks = [...document.querySelectorAll('[role="menuitemradio"]')].map(
      (item) => item.textContent,
    );
    expect(tasks.map((text) => text?.replace(/\d+d$/, ""))).toEqual([
      "third sweep",
      "check the inbox",
      "first sweep",
    ]);
    await page.getByRole("menuitemradio", { name: /first sweep/ }).click();
    expect(state.openRun.mock.calls.map(([target]) => target.id)).toEqual(["s1"]);
  });

  it("hides the run menu for a bot with one run", async () => {
    state.groups = groupBotRuns([runs[1]!]);
    state.shell = runs[1];
    await using screen = await render(<RunView />);
    await expect.element(screen.getByRole("heading", { name: "Scout" })).toBeVisible();
    expect(screen.container.textContent).not.toContain("Run 1 of 1");
  });

  it("offers Stop only while the run can stop", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = runs[1];
    const onStop = vi.fn();
    await using screen = await render(<RunView canStop onStop={onStop} />);
    await screen.getByRole("button", { name: "Stop" }).click();
    expect(onStop).toHaveBeenCalledOnce();
  });

  it("gives the composer back while the run waits for an answer", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = { ...runs[1], hasPendingApprovals: true };
    await using screen = await render(<RunView />);
    await expect.element(screen.getByText("composer")).toBeVisible();
    await expect.element(screen.getByText(/^Waiting for you for /)).toBeVisible();
  });

  it("leaves threads of other environments to the regular thread view", async () => {
    state.groups = groupBotRuns(runs);
    state.shell = null;
    await using screen = await render(<RunView />);
    await expect.element(screen.getByText("composer")).toBeVisible();
    expect(screen.container.textContent).not.toContain("Scout");
  });
});
