import { describe, expect, it } from "vite-plus/test";

import { sidebarFooterItemVisible } from "./sidebarFooterItems.logic";

describe("sidebarFooterItemVisible", () => {
  it.each([
    [true, {}, "fork", true],
    [true, { sidebarFooterFork: false }, "fork", false],
    [false, {}, "fork", false],
  ] as const)("master %s, features %j: %s visible is %s", (master, features, item, expected) => {
    expect(sidebarFooterItemVisible({ master, features }, item)).toBe(expected);
  });

  it.each([
    [true, {}, true, true],
    [true, { botThreads: false }, true, false],
    [false, {}, true, false],
    [true, {}, false, false],
  ] as const)(
    "master %s, features %j, bots environment %s: bots visible is %s",
    (master, features, hasBotsEnvironment, expected) => {
      expect(sidebarFooterItemVisible({ master, features }, "bots", hasBotsEnvironment)).toBe(
        expected,
      );
    },
  );
});
