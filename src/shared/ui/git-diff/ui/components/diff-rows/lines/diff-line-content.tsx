import { observer } from 'mobx-react-lite';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import { useRowSearchHighlight } from '../../diff-search';
import { useDiffSyntaxHighlight } from '../../diff-syntax-highlight';
import { HighlightedCode } from '../../highlighted-code';

export const DiffLineContent = observer(
  ({
    line,
    pairedLine,
    rowId,
    syntaxSide,
  }: {
    line: DiffDisplayLine;
    pairedLine: DiffDisplayLine | null;
    rowId?: string;
    syntaxSide?: 'old' | 'new';
  }) => {
    const syntax = useDiffSyntaxHighlight(syntaxSide);
    const searchHighlight = useRowSearchHighlight(rowId);
    const old = syntaxSide === 'old' || line.newLine === null;
    return (
      <code
        data-nav-side={old ? 'old' : 'new'}
        data-nav-line={old ? line.oldLine : line.newLine}
        ref={syntax?.lineRef(line, pairedLine)}
      >
        <HighlightedCode
          text={line.text}
          tokens={syntax?.getTokens(line)}
          wordDiffSegments={syntax?.getWords(line, pairedLine) ?? null}
          searchHighlight={searchHighlight}
        />
      </code>
    );
  },
);
