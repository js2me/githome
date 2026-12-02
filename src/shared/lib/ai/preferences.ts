import { appStorage } from '@/shared/lib/storage';
import { type AiTask, type CodexModelSelection, isCodexOption } from './types';

export const codexEnabledKey = appStorage.key('codex-enabled', false);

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
