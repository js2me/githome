import type { WordDiffSegment } from '@/shared/lib/diff/compute-word-diff';
import type { DiffEngine } from '@/shared/lib/diff/engines/options';
import type { SyntaxLanguage } from '../languages/supported-languages';
import type { SyntaxTheme, SyntaxToken } from '../syntax-highlighter';

export type DiffDecorationRequest =
  | {
      type: 'words';
      engine: DiffEngine;
      pairs: { oldText: string; newText: string; variant: 'delete' | 'add' }[];
    }
  | {
      type: 'syntax';
      id: string;
      start: number;
      language: SyntaxLanguage;
      theme: SyntaxTheme;
      lines: string[];
      emit: boolean;
    };

export type DiffDecorationResponse =
  | { type: 'words'; words: WordDiffSegment[][] }
  | { type: 'syntax'; tokens: SyntaxToken[][] }
  | { type: 'missing-state' }
  | { type: 'error' };

export interface DiffGrammarPreload {
  type: 'preload';
  language: SyntaxLanguage;
  theme: SyntaxTheme;
  sample: string;
}
