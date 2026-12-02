import { appStorage } from '@/shared/lib/storage';
import {
  type AiTask,
  CODEX_SYSTEM_PROMPT_DEFAULT,
  CODEX_SYSTEM_PROMPT_LIMIT,
  type CodexModelSelection,
  isCodexOption,
  isCodexSystemPrompt,
} from './types';

export const codexEnabledKey = appStorage.key('codex-enabled', false);
const codexSystemPromptKey = appStorage.key<string>(
  'codex-system-prompt',
  CODEX_SYSTEM_PROMPT_DEFAULT,
);

export function getCodexSystemPrompt() {
  const value = codexSystemPromptKey.value;
  return isCodexSystemPrompt(value) ? value : CODEX_SYSTEM_PROMPT_DEFAULT;
}

export function setCodexSystemPrompt(value: string) {
  codexSystemPromptKey.value = value
    .replaceAll('\0', '')
    .slice(0, CODEX_SYSTEM_PROMPT_LIMIT);
}

const codexSelections = appStorage.key<
  Partial<Record<AiTask, CodexModelSelection>>
>('codex-model-selections', {});

export function getCodexSelection(task: AiTask): CodexModelSelection {
  const saved = codexSelections.value?.[task];
  const model = isCodexOption(saved?.model) ? saved.model : undefined;
  const effort = isCodexOption(saved?.effort) ? saved.effort : undefined;
  return { ...(model && { model }), ...(effort && { effort }) };
}

export function setCodexSelection(
  task: AiTask,
  selection: CodexModelSelection,
) {
  const next = { ...codexSelections.value };
  if (selection.model || selection.effort) next[task] = selection;
  else delete next[task];
  codexSelections.value = next;
}
