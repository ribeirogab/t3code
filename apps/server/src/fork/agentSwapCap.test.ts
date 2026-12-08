import { assert, describe, it } from "@effect/vitest";
import { overrideForkFeatureSettings } from "@t3tools/contracts/fork/forkFeatures";
import * as Effect from "effect/Effect";

import { capsSwap, cgroupLineage, makeAgentsCanSwap } from "./agentSwapCap.ts";

const agentSlice =
  "/user.slice/user-1000.slice/user@1000.service/app.slice/app-t3code.slice/app-t3code-agents.slice";

function agentsCanSwap(input: {
  readonly hostHasSwap: boolean;
  readonly controlGroup?: string;
  readonly swapMax: Readonly<Record<string, string>>;
}) {
  const reads: Array<string> = [];
  const shows: Array<string> = [];
  const canSwap = makeAgentsCanSwap({
    hostHasSwap: Effect.succeed(input.hostHasSwap),
    agentSliceControlGroup: Effect.sync(() => {
      shows.push("show");
      return input.controlGroup ?? agentSlice;
    }),
    readCgroupFile: (controlGroup, file) =>
      Effect.sync(() => {
        reads.push(`${controlGroup}/${file}`);
        return input.swapMax[controlGroup] ?? "max\n";
      }),
  });
  return { canSwap, reads, shows };
}

describe("cgroupLineage", () => {
  it("lists every cgroup from the top down to the agent slice", () => {
    assert.deepStrictEqual(cgroupLineage("/user.slice/user-1000.slice/app.slice"), [
      "/user.slice",
      "/user.slice/user-1000.slice",
      "/user.slice/user-1000.slice/app.slice",
    ]);
    assert.deepStrictEqual(cgroupLineage(""), []);
  });
});

describe("capsSwap", () => {
  it("treats only a byte limit as a cap", () => {
    assert.isTrue(capsSwap("2147483648\n"));
    assert.isTrue(capsSwap("0\n"));
    assert.isFalse(capsSwap("max\n"));
    assert.isFalse(capsSwap(""));
  });
});

describe("makeAgentsCanSwap", () => {
  it.effect("keeps the throttle when no cgroup above the agents caps swap", () =>
    Effect.gen(function* () {
      const { canSwap, reads } = agentsCanSwap({ hostHasSwap: true, swapMax: {} });
      assert.isTrue(yield* canSwap);
      assert.strictEqual(reads.at(-1), `${agentSlice}/memory.swap.max`);
      assert.strictEqual(reads.length, 6);
    }),
  );

  it.effect("drops the throttle when user.slice caps swap", () =>
    Effect.gen(function* () {
      const { canSwap } = agentsCanSwap({
        hostHasSwap: true,
        swapMax: { "/user.slice": "2147483648\n" },
      });
      assert.isFalse(yield* canSwap);
    }),
  );

  it.effect("reads no cgroup when the host has no swap", () =>
    Effect.gen(function* () {
      const { canSwap, reads, shows } = agentsCanSwap({ hostHasSwap: false, swapMax: {} });
      assert.isFalse(yield* canSwap);
      assert.deepStrictEqual([reads, shows], [[], []]);
    }),
  );

  it.effect("follows the host when systemd gives no control group", () =>
    Effect.gen(function* () {
      const { canSwap, reads } = agentsCanSwap({
        hostHasSwap: true,
        controlGroup: "",
        swapMax: { "/user.slice": "0\n" },
      });
      assert.isTrue(yield* canSwap);
      assert.deepStrictEqual(reads, []);
    }),
  );

  it.effect("asks systemd for the slice once it knows its control group", () =>
    Effect.gen(function* () {
      const { canSwap, shows } = agentsCanSwap({ hostHasSwap: true, swapMax: {} });
      yield* canSwap;
      yield* canSwap;
      assert.strictEqual(shows.length, 1);
    }),
  );

  it.effect("behaves like upstream with the toggle off", () =>
    Effect.gen(function* () {
      using _ = overrideForkFeatureSettings({ features: { agentSwapCap: false } });
      const { canSwap, reads } = agentsCanSwap({
        hostHasSwap: true,
        swapMax: { "/user.slice": "2147483648\n" },
      });
      assert.isTrue(yield* canSwap);
      assert.deepStrictEqual(reads, []);
    }),
  );
});
