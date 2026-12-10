export const diffEngineOptions = [
  { id: 'vscode', label: 'settings.diffEngineVscode' },
  { id: 'syntax', label: 'settings.diffEngineSyntax' },
  { id: 'classic', label: 'settings.diffEngineClassic' },
] as const;

export type DiffEngine = (typeof diffEngineOptions)[number]['id'];

export const defaultDiffEngine: DiffEngine = 'vscode';
