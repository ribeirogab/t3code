import { agentLanguageLine, forkAgentLanguage } from "@t3tools/contracts/fork/forkFeatures";

import {
  T3_CODE_ORCHESTRATION_INSTRUCTIONS,
  type T3CodeOrchestrationOptions,
  t3CodeOrchestrationInstructions,
  t3CodeOrchestrationSections,
} from "../server/orchestrationInstructions.ts";

const upstreamSections = new Map<string, ReadonlyArray<string>>();

function upstreamOrchestrationSections(
  nativeSubagents: boolean,
  options: T3CodeOrchestrationOptions,
): ReadonlyArray<string> {
  const key = `${nativeSubagents}:${options.themeRouting === true}:${options.widgetRouting === true}`;
  const cached = upstreamSections.get(key);
  if (cached !== undefined) return cached;
  const sections = t3CodeOrchestrationSections(nativeSubagents, options);
  upstreamSections.set(key, sections);
  return sections;
}

function agentLanguageSection(): string | undefined {
  const language = forkAgentLanguage();
  return language === ""
    ? undefined
    : `### Language\n\n- ${agentLanguageLine(language)} This holds for every reply, also after a notification, a compaction, a goal continuation, or long output in another language.`;
}

export function forkOrchestrationSections(
  nativeSubagents = true,
  options: T3CodeOrchestrationOptions = {},
): ReadonlyArray<string> {
  const sections = upstreamOrchestrationSections(nativeSubagents, options);
  const language = agentLanguageSection();
  return language === undefined ? sections : [...sections, language];
}

export function forkOrchestrationInstructions(
  options: T3CodeOrchestrationOptions = {},
  nativeSubagents = true,
): string {
  const instructions = !nativeSubagents
    ? upstreamOrchestrationSections(false, options).join("\n\n")
    : options.themeRouting || options.widgetRouting
      ? t3CodeOrchestrationInstructions(options)
      : T3_CODE_ORCHESTRATION_INSTRUCTIONS;
  const language = agentLanguageSection();
  return language === undefined ? instructions : `${instructions}\n${language}\n`;
}
