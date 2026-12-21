import { observer } from 'mobx-react-lite';
import { useContext } from 'react';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import { ReferenceCodeLens } from '@/shared/ui/code-navigation/ui/components/reference-code-lens';
import { CodeNavigationContext } from '@/shared/ui/code-navigation/ui/context';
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
    const navigation = useContext(CodeNavigationContext);
    const lineNumber = old ? line.oldLine : line.newLine;
    const code = (
      <code
        data-nav-side={old ? 'old' : 'new'}
        data-nav-line={lineNumber}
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
    if (
      !navigation ||
      !lineNumber ||
      !navigation.mayHaveReferenceLens(line.text, old)
    )
      return code;
    return (
      <div className="relative">
        <ReferenceCodeLens
          navigation={navigation}
          line={lineNumber}
          old={old}
        />
        {code}
      </div>
    );
  },
);
