import type { JSX } from 'solid-js';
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
):
  | (JSX.CSSProperties & {
      '--diff-token'?: string;
    })
  | undefined => {
  if (!token) return undefined;
  const flags = token.fontStyle ?? 0;
  return {
    '--diff-token': token.color,
    'font-style': flags & 1 ? 'italic' : undefined,
    'font-weight': flags & 2 ? 'bold' : undefined,
    'text-decoration': flags & 4 ? 'underline' : undefined,
  };
};
export const HighlightedCode = (props: {
  code: HTMLElement;
  text: string;
  tokens?: SyntaxToken[] | null;
  wordDiffSegments: WordDiffSegment[] | null;
  rowId?: string;
}) => {
  const highlight = useRowSearchHighlight(props.rowId, props.code);
  return (
    <>
      {(() => {
        const { text, tokens, wordDiffSegments } = props;
        const searchHighlight = highlight();
        if (
          !tokens?.length &&
          !wordDiffSegments?.length &&
          !searchHighlight.ranges.length
        )
          return text || ' ';
        const syntax = tokens && mapTokensToGitlabDiffSyntax(tokens);
        let tokenIndex = 0;
        let wordIndex = 0;
        let tokenEnd = syntax?.[0]?.content.length ?? Infinity;
        let wordEnd = wordDiffSegments?.[0]?.text.length ?? Infinity;
        const appendSyntax = (
          start: number,
          end: number,
          nodes: JSX.Element[],
        ) => {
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
                  style={/* @once */ tokenStyle(token)}
                  class={/* @once */ token.color ? 'git-diff-token' : undefined}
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
          {
            text,
            ...searchHighlight,
          },
          (start, end) => {
            if (!syntax?.length && !wordDiffSegments?.length)
              return text.slice(start, end);
            const nodes: JSX.Element[] = [];
            while (start < end) {
              while (wordEnd <= start) {
                wordIndex += 1;
                wordEnd +=
                  wordDiffSegments?.[wordIndex]?.text.length ?? Infinity;
              }
              const fragmentEnd = Math.min(end, wordEnd);
              const wordChange = wordDiffSegments?.[wordIndex]?.highlight;
              if (wordChange) {
                const fragments: JSX.Element[] = [];
                appendSyntax(start, fragmentEnd, fragments);
                nodes.push(
                  <span class={/* @once */ wordChangeClasses[wordChange]}>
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
      })()}
    </>
  );
};
