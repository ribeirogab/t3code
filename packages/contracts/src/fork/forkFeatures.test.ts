import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_FORK_FEATURE_SETTINGS,
  forkFeatureActive,
  isForkFeatureOn,
  overrideForkFeatureSettings,
} from "./forkFeatures.ts";

describe("isForkFeatureOn", () => {
  it("turns every feature on by default and off with the master switch", () => {
    expect(isForkFeatureOn(DEFAULT_FORK_FEATURE_SETTINGS, "parkedThreads")).toBe(true);
    expect(isForkFeatureOn({ master: false, features: {} }, "parkedThreads")).toBe(false);
    expect(
      isForkFeatureOn({ master: false, features: { parkedThreads: true } }, "parkedThreads"),
    ).toBe(false);
  });

  it("turns off only the feature stored as false", () => {
    const settings = { master: true, features: { agentSwapCap: false, retired: false } };
    expect(isForkFeatureOn(settings, "agentSwapCap")).toBe(false);
    expect(isForkFeatureOn(settings, "parkedThreads")).toBe(true);
  });

  it("restores the active settings when an override ends", () => {
    {
      using _settings = overrideForkFeatureSettings({ master: false });
      expect(forkFeatureActive("parkedThreads")).toBe(false);
    }
    expect(forkFeatureActive("parkedThreads")).toBe(true);
  });
});
