import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  ALL_BOT_FOLDERS,
  botOverviewCounts,
  botRunKey,
  filterBotGroups,
  findBotRunPosition,
  groupBotRuns,
  listBotFolders,
  NO_BOT_FOLDER,
  parseBotTitle,
  resolveBotFolderFilter,
  resolveBotRowDetail,
  resolveBotState,
  resolveBotsDot,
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

  it("lists the folders found, sorted", () => {
    expect(listBotFolders(groupBotRuns(runs))).toEqual(["personal", "work"]);
  });
});

describe("folder filter", () => {
  const groups = groupBotRuns([
    run("s1", "personal/Scout: a", "2026-11-20T10:00:00.000Z"),
    run("d1", "work/Digest: b", "2026-11-21T10:00:00.000Z"),
    run("x1", "Sentinel: c", "2026-11-18T10:00:00.000Z"),
  ]);
  const names = (filter: string) => filterBotGroups(groups, filter).map((group) => group.name);

  it("shows every bot under All", () => {
    expect(names(ALL_BOT_FOLDERS)).toEqual(["Digest", "Scout", "Sentinel"]);
  });

  it("shows one folder", () => {
    expect(names("personal")).toEqual(["Scout"]);
  });

  it("shows bots without a folder under No folder", () => {
    expect(names(NO_BOT_FOLDER)).toEqual(["Sentinel"]);
  });

  it("reads a saved folder that no longer exists as All", () => {
    expect(resolveBotFolderFilter("archive", groups)).toBe(ALL_BOT_FOLDERS);
    expect(resolveBotFolderFilter("work", groups)).toBe("work");
    expect(resolveBotFolderFilter(NO_BOT_FOLDER, groups)).toBe(NO_BOT_FOLDER);
  });
});

describe("botOverviewCounts", () => {
  const nowMs = Date.parse("2026-11-28T12:00:00.000Z");

  it("counts the latest run of each bot and the runs of the last 7 days", () => {
    const groups = groupBotRuns([
      run("s1", "personal/Scout: old", "2026-11-10T10:00:00.000Z", failed("boom")),
      run("s2", "personal/Scout: now", "2026-11-28T11:00:00.000Z", working()),
      run("d1", "work/Digest: b", "2026-11-27T10:00:00.000Z", failed("timeout")),
      run("x1", "Sentinel: c", "2026-11-22T10:00:00.000Z"),
      run("x2", "Sentinel: d", "2026-11-20T10:00:00.000Z"),
    ]);
    expect(botOverviewCounts(groups, nowMs)).toEqual({
      working: 1,
      failed: 1,
      idle: 1,
      runsThisWeek: 3,
    });
  });

  it("leaves offline bots out of the state counts", () => {
    const groups = groupBotRuns([
      run("s1", "Scout: a", "2026-11-28T10:00:00.000Z", { connectionPhase: "offline" }),
    ]);
    expect(resolveBotState(groups[0]!.runs[0]!)).toBe("offline");
    expect(botOverviewCounts(groups, nowMs)).toMatchObject({ working: 0, failed: 0, idle: 0 });
  });

  it("counts a run waiting for the owner as working", () => {
    const groups = groupBotRuns([
      run("s1", "Scout: a", "2026-11-28T10:00:00.000Z", { hasPendingApprovals: true }),
    ]);
    expect(resolveBotState(groups[0]!.runs[0]!)).toBe("attention");
    expect(botOverviewCounts(groups, nowMs).working).toBe(1);
  });
});

describe("resolveBotsDot", () => {
  const at = "2026-11-28T10:00:00.000Z";

  it("shows working even when other bots have unread finished runs", () => {
    expect(resolveBotsDot([run("a", "Scout: a", at, working()), run("b", "Digest: b", at)])).toBe(
      "working",
    );
  });

  it("puts a bot waiting for the owner first, then a failure", () => {
    expect(
      resolveBotsDot([
        run("a", "Scout: a", at, working()),
        run("b", "Digest: b", at, failed("boom")),
        run("c", "Triage: c", at, { hasPendingUserInput: true }),
      ]),
    ).toBe("attention");
    expect(
      resolveBotsDot([run("a", "Scout: a", at, working()), run("b", "Digest: b", at, failed("x"))]),
    ).toBe("failed");
  });

  it("has no dot when every bot is idle or offline", () => {
    expect(
      resolveBotsDot([
        run("a", "Scout: a", at),
        run("b", "Digest: b", at, { connectionPhase: "offline" }),
      ]),
    ).toBeNull();
  });
});

describe("findBotRunPosition", () => {
  const groups = groupBotRuns([
    run("s1", "Scout: a", "2026-11-20T10:00:00.000Z"),
    run("s2", "Scout: b", "2026-11-21T10:00:00.000Z"),
    run("s3", "Scout: c", "2026-11-22T10:00:00.000Z"),
  ]);

  it("numbers the run among its bot's runs, with its neighbors", () => {
    const position = findBotRunPosition(groups, botRunKey(groups[0]!.runs[1]!));
    expect(position).toMatchObject({ number: 2, total: 3 });
    expect(position?.previous?.id).toBe("s1");
    expect(position?.next?.id).toBe("s3");
  });

  it("has no neighbor past either end", () => {
    expect(findBotRunPosition(groups, botRunKey(groups[0]!.runs[0]!))?.previous).toBeNull();
    expect(findBotRunPosition(groups, botRunKey(groups[0]!.runs[2]!))?.next).toBeNull();
  });

  it("finds nothing for a thread outside the bots", () => {
    expect(findBotRunPosition(groups, "other")).toBeNull();
  });
});

describe("resolveBotRowDetail", () => {
  it("shows the last error of a failed run", () => {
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

  it("shows the task and when the run ended otherwise", () => {
    const thread = run("s1", "personal/Scout: status", "2026-11-28T10:00:00.000Z", {
      latestRun: { completedAt: "2026-11-28T10:05:00.000Z" } as BotRun["latestRun"],
    });
    expect(resolveBotRowDetail(thread, "idle")).toEqual({
      kind: "task",
      text: "status",
      at: "2026-11-28T10:05:00.000Z",
    });
  });
});
