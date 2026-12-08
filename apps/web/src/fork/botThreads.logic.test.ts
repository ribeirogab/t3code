import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import type { TimelineEntry } from "~/session-logic";

import {
  ALL_BOT_FOLDERS,
  botFolderLabel,
  botRunKey,
  botRunStatusText,
  countBotStates,
  filterBotGroups,
  findBotRunPosition,
  groupBotRuns,
  NO_BOT_FOLDER,
  parseBotTitle,
  pickBotRunToOpen,
  resolveBotFolderFilter,
  resolveBotRowDetail,
  resolveBotState,
  sectionBotGroups,
  withoutBotPrompt,
  type BotRun,
} from "./botThreads.logic";

const environmentId = EnvironmentId.make("bots");

function run(
  id: string,
  title: string,
  createdAt: string,
  overrides: Partial<BotRun> = {},
): BotRun {
  return {
    environmentId,
    id: ThreadId.make(id),
    title,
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
    ...overrides,
  };
}

function working(): Partial<BotRun> {
  return { runtime: { status: "running" } as BotRun["runtime"] };
}

function failed(lastError: string): Partial<BotRun> {
  return { runtime: { status: "failed", lastError } as BotRun["runtime"] };
}

function needsAnswer(): Partial<BotRun> {
  return { hasPendingApprovals: true };
}

describe("parseBotTitle", () => {
  it.each([
    ["personal/Scout: status of x", { folder: "personal", bot: "Scout", task: "status of x" }],
    ["Scout: x", { folder: null, bot: "Scout", task: "x" }],
    ["x", { folder: null, bot: "x", task: "x" }],
    [
      "work/Digest: Overnight: CI failures",
      { folder: "work", bot: "Digest", task: "Overnight: CI failures" },
    ],
    ["Scout:x", { folder: null, bot: "Scout:x", task: "Scout:x" }],
    ["a/b/c: d", { folder: null, bot: "a/b/c: d", task: "a/b/c: d" }],
  ])("%s", (title, expected) => {
    expect(parseBotTitle(title)).toEqual(expected);
  });
});

describe("groupBotRuns", () => {
  const runs = [
    run("s2", "personal/Scout: second", "2026-11-20T10:00:00.000Z"),
    run("d1", "work/Digest: digest", "2026-11-21T10:00:00.000Z"),
    run("s1", "personal/Scout: first", "2026-11-19T10:00:00.000Z"),
    run("x1", "Sentinel: disk", "2026-11-18T10:00:00.000Z"),
    run("o1", "scout: other folder", "2026-11-17T10:00:00.000Z"),
  ];

  it("keys groups on folder and bot, newest latest run first, runs oldest first", () => {
    const groups = groupBotRuns(runs);
    expect(groups.map((group) => [group.folder, group.name])).toEqual([
      ["work", "Digest"],
      ["personal", "Scout"],
      [null, "Sentinel"],
      [null, "scout"],
    ]);
    expect(groups[1]!.runs.map((entry) => entry.id)).toEqual(["s1", "s2"]);
  });

  it("gives a title without a bot prefix its own row", () => {
    const groups = groupBotRuns([run("t", "Fix the build", "2026-11-20T10:00:00.000Z")]);
    expect(groups).toMatchObject([{ folder: null, name: "Fix the build" }]);
  });

  it("sections the bots by environment, named ones sorted and the rest last", () => {
    const sections = sectionBotGroups(groupBotRuns(runs));
    expect(
      sections.map((section) => [section.folder, section.groups.map((group) => group.name)]),
    ).toEqual([
      ["personal", ["Scout"]],
      ["work", ["Digest"]],
      [NO_BOT_FOLDER, ["Sentinel", "scout"]],
    ]);
  });
});

describe("environment filter", () => {
  const groups = groupBotRuns([
    run("s1", "personal/Scout: a", "2026-11-20T10:00:00.000Z"),
    run("d1", "work/Digest: b", "2026-11-21T10:00:00.000Z"),
    run("x1", "Sentinel: c", "2026-11-18T10:00:00.000Z"),
  ]);
  const names = (filter: string) => filterBotGroups(groups, filter).map((group) => group.name);

  it("shows every bot under All environments", () => {
    expect(names(ALL_BOT_FOLDERS)).toEqual(["Digest", "Scout", "Sentinel"]);
  });

  it("shows one environment", () => {
    expect(names("personal")).toEqual(["Scout"]);
  });

  it("shows bots without a prefix under No environment", () => {
    expect(names(NO_BOT_FOLDER)).toEqual(["Sentinel"]);
  });

  it("reads a saved environment that no longer exists as All environments", () => {
    expect(resolveBotFolderFilter("archive", groups)).toBe(ALL_BOT_FOLDERS);
    expect(resolveBotFolderFilter("work", groups)).toBe("work");
    expect(resolveBotFolderFilter(NO_BOT_FOLDER, groups)).toBe(NO_BOT_FOLDER);
  });

  it("names the choices", () => {
    expect(botFolderLabel(ALL_BOT_FOLDERS)).toBe("All environments");
    expect(botFolderLabel(NO_BOT_FOLDER)).toBe("No environment");
    expect(botFolderLabel("work")).toBe("work");
  });
});

describe("pickBotRunToOpen", () => {
  const pick = (runs: BotRun[]) => pickBotRunToOpen(groupBotRuns(runs))?.id ?? null;

  it("opens the bot that needs the owner, then working, then failed, then the latest idle", () => {
    const idleOld = run("i1", "a/Old: x", "2026-11-20T10:00:00.000Z");
    const idleNew = run("i2", "a/New: x", "2026-11-21T10:00:00.000Z");
    const broken = run("f1", "a/Broken: x", "2026-11-19T10:00:00.000Z", failed("boom"));
    const busy = run("w1", "a/Busy: x", "2026-11-18T10:00:00.000Z", working());
    const asking = run("q1", "a/Asking: x", "2026-11-17T10:00:00.000Z", needsAnswer());
    expect(pick([idleOld, idleNew, broken, busy, asking])).toBe("q1");
    expect(pick([idleOld, idleNew, broken, busy])).toBe("w1");
    expect(pick([idleOld, idleNew, broken])).toBe("f1");
    expect(pick([idleOld, idleNew])).toBe("i2");
  });

  it("opens the latest run of the chosen bot", () => {
    expect(
      pick([
        run("s1", "Scout: a", "2026-11-20T10:00:00.000Z"),
        run("s2", "Scout: b", "2026-11-21T10:00:00.000Z"),
      ]),
    ).toBe("s2");
  });

  it("opens nothing without bots", () => {
    expect(pick([])).toBeNull();
  });
});

describe("countBotStates", () => {
  it("counts the latest run of each bot that needs the owner, works or failed", () => {
    const groups = groupBotRuns([
      run("s1", "Scout: old", "2026-11-10T10:00:00.000Z", failed("boom")),
      run("s2", "Scout: now", "2026-11-28T11:00:00.000Z", working()),
      run("d1", "Digest: b", "2026-11-27T10:00:00.000Z", failed("timeout")),
      run("q1", "Triage: c", "2026-11-22T10:00:00.000Z", needsAnswer()),
      run("x1", "Sentinel: d", "2026-11-20T10:00:00.000Z"),
      run("o1", "Offline: e", "2026-11-20T10:00:00.000Z", { connectionPhase: "offline" }),
    ]);
    expect(countBotStates(groups)).toEqual({ attention: 1, working: 1, failed: 1 });
  });

  it("reads an offline bot as offline", () => {
    expect(
      resolveBotState(
        run("s1", "Scout: a", "2026-11-28T10:00:00.000Z", { connectionPhase: "offline" }),
      ),
    ).toBe("offline");
  });
});

describe("findBotRunPosition", () => {
  const groups = groupBotRuns([
    run("s1", "Scout: a", "2026-11-20T10:00:00.000Z"),
    run("s2", "Scout: b", "2026-11-21T10:00:00.000Z"),
    run("s3", "Scout: c", "2026-11-22T10:00:00.000Z"),
  ]);

  it("numbers the run among its bot's runs", () => {
    const position = findBotRunPosition(groups, botRunKey(groups[0]!.runs[1]!));
    expect(position?.number).toBe(2);
    expect(position?.group.runs).toHaveLength(3);
  });

  it("finds nothing for a thread outside the bots", () => {
    expect(findBotRunPosition(groups, "other")).toBeNull();
  });
});

describe("resolveBotRowDetail", () => {
  it("shows the first line of the last error of a failed run", () => {
    const thread = run(
      "s1",
      "Scout: status",
      "2026-11-28T10:00:00.000Z",
      failed("\n401 from the inbox\nstack"),
    );
    expect(resolveBotRowDetail(thread, "failed")).toEqual({
      kind: "error",
      text: "401 from the inbox",
    });
  });

  it("shows the task otherwise", () => {
    const thread = run("s1", "personal/Scout: status", "2026-11-28T10:00:00.000Z");
    expect(resolveBotRowDetail(thread, "idle")).toEqual({ kind: "task", text: "status" });
  });
});

describe("botRunStatusText", () => {
  const nowMs = Date.parse("2026-11-28T15:00:00.000Z");
  const ended = (status: "completed" | "failed"): Partial<BotRun> => ({
    latestRun: {
      status,
      startedAt: "2026-11-28T09:43:00.000Z",
      completedAt: "2026-11-28T10:00:00.000Z",
    } as BotRun["latestRun"],
  });

  it("says how long a working run has worked", () => {
    const thread = run("s1", "Scout: a", "2026-11-28T14:44:14.000Z", {
      ...working(),
      latestRun: {
        status: "running",
        startedAt: "2026-11-28T14:44:14.000Z",
      } as BotRun["latestRun"],
    });
    expect(botRunStatusText(thread, "working", nowMs)).toBe("Working for 15m 46s");
  });

  it("says how long a run has waited for the owner", () => {
    const thread = run("s1", "Scout: a", "2026-11-28T14:56:00.000Z", needsAnswer());
    expect(botRunStatusText(thread, "attention", nowMs)).toBe("Waiting for you for 4m 0s");
  });

  it("says when a run failed and after how long", () => {
    const thread = run("s1", "Scout: a", "2026-11-28T09:43:00.000Z", ended("failed"));
    expect(botRunStatusText(thread, "failed", nowMs)).toBe("Failed 5h ago, after 17m 0s");
  });

  it("says when a run finished and how long it took", () => {
    const thread = run("s1", "Scout: a", "2026-11-28T09:43:00.000Z", ended("completed"));
    expect(botRunStatusText(thread, "idle", nowMs)).toBe("Finished 5h ago, took 17m 0s");
  });

  it("has nothing to say for a run that never ran", () => {
    expect(botRunStatusText(run("s1", "Scout: a", "2026-11-28T09:43:00.000Z"), "idle", nowMs)).toBe(
      null,
    );
  });
});

describe("withoutBotPrompt", () => {
  const message = (id: string, role: "user" | "assistant"): TimelineEntry => ({
    id,
    kind: "message",
    createdAt: "2026-11-28T10:00:00.000Z",
    message: {
      id: MessageId.make(id),
      role,
      text: id,
      runId: null,
      streaming: false,
      createdAt: "2026-11-28T10:00:00.000Z",
    } as Extract<TimelineEntry, { kind: "message" }>["message"],
  });

  it("drops the prompt that started the run and keeps later messages", () => {
    const entries = [
      message("prompt", "user"),
      message("reply", "assistant"),
      message("answer", "user"),
    ];
    expect(withoutBotPrompt(entries).map((entry) => entry.id)).toEqual(["reply", "answer"]);
  });

  it("keeps a timeline without a prompt as it is", () => {
    const entries = [message("reply", "assistant")];
    expect(withoutBotPrompt(entries)).toBe(entries);
  });
});
