import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { ThreadId, TrimmedString } from "../baseSchemas.ts";
import { ForkFeatureSettings, ForkFeatureSettingsPatch } from "./forkFeatures.ts";

export const ForkServerSettingsFields = {
  agentLanguage: TrimmedString.pipe(Schema.withDecodingDefault(Effect.succeed(""))),
  botsEnvironment: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))),
  forkFeatures: ForkFeatureSettings.pipe(Schema.withDecodingDefault(Effect.succeed({}))),
  parkedThreadIds: Schema.Array(ThreadId).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
};

export const ForkServerSettingsPatchFields = {
  agentLanguage: Schema.optionalKey(TrimmedString),
  botsEnvironment: Schema.optionalKey(Schema.Boolean),
  forkFeatures: Schema.optionalKey(ForkFeatureSettingsPatch),
  parkedThreadIds: Schema.optionalKey(Schema.Array(ThreadId)),
};
