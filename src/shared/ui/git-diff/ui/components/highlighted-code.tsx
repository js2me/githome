import { type CSSProperties, memo, type ReactNode } from 'react';
import type { WordDiffSegment } from '@/shared/lib/diff/compute-word-diff';
import { mapTokensToGitlabDiffSyntax } from '@/shared/lib/gitlab/syntax/diff-syntax';
import type { SyntaxToken } from '@/shared/lib/syntax-highlight/syntax-highlighter';
import { useRowSearchHighlight } from './diff-search/diff-search-context';
import { renderSearchHighlightedText } from './diff-search/search-highlighted-text';

const wordChangeClasses = {
  add: 'git-diff-inline-added',
  del: 'git-diff-inline-removed',
};

const tokenStyle = (
  token?: SyntaxToken,
): (CSSProperties & { '--diff-token'?: string }) | undefined => {
  if (!token) return undefined;
  const flags = token.fontStyle ?? 0;
  return {
    '--diff-token': token.color,
    fontStyle: flags & 1 ? 'italic' : undefined,
    fontWeight: flags & 2 ? 'bold' : undefined,
    textDecoration: flags & 4 ? 'underline' : undefined,
  };
};

export const HighlightedCode = memo(
  ({
    text,
    tokens,
    wordDiffSegments,
    rowId,
  }: {
    text: string;
    tokens?: SyntaxToken[] | null;
    wordDiffSegments: WordDiffSegment[] | null;
    rowId?: string;
  }) => {
    const searchHighlight = useRowSearchHighlight(rowId);
    const syntax = tokens && mapTokensToGitlabDiffSyntax(tokens);
    let tokenIndex = 0;
    let wordIndex = 0;
    let tokenEnd = syntax?.[0]?.content.length ?? Infinity;
    let wordEnd = wordDiffSegments?.[0]?.text.length ?? Infinity;

    const appendSyntax = (start: number, end: number, nodes: ReactNode[]) => {
      while (start < end) {
        while (tokenEnd <= start) {
          tokenIndex += 1;
          tokenEnd += syntax?.[tokenIndex]?.content.length ?? Infinity;
        }
        const next = Math.min(end, tokenEnd);
        const token = syntax?.[tokenIndex];
        const content = text.slice(start, next);
        nodes.push(
          token ? (
            <span
              key={start}
              style={tokenStyle(token)}
              className={token.color ? 'git-diff-token' : undefined}
            >
              {content}
            </span>
          ) : (
            content
          ),
        );
        start = next;
      }
    };

    // Keep a change's outline continuous across syntax tokens. Search matches
    // are rendered separately and keep their own contrast colors.
    return renderSearchHighlightedText(
      { text, ...searchHighlight },
      (start, end) => {
        if (!syntax?.length && !wordDiffSegments?.length)
          return text.slice(start, end);
        const nodes: ReactNode[] = [];
        while (start < end) {
          while (wordEnd <= start) {
            wordIndex += 1;
            wordEnd += wordDiffSegments?.[wordIndex]?.text.length ?? Infinity;
          }

          const fragmentEnd = Math.min(end, wordEnd);
          const wordChange = wordDiffSegments?.[wordIndex]?.highlight;
          if (wordChange) {
            const fragments: ReactNode[] = [];
            appendSyntax(start, fragmentEnd, fragments);
            nodes.push(
              <span key={start} className={wordChangeClasses[wordChange]}>
                {fragments}
              </span>,
            );
          } else {
            appendSyntax(start, fragmentEnd, nodes);
          }
          start = fragmentEnd;
        }
        return nodes;
      },
    );
  },
);
