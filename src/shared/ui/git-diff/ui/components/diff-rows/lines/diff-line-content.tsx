import { onCleanup, useContext } from 'solid-js';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import { ReferenceCodeLens } from '@/shared/ui/code-navigation/ui/components/reference-code-lens';
import { CodeNavigationContext } from '@/shared/ui/code-navigation/ui/context';
import { useDiffSyntaxHighlight } from '../../diff-syntax-highlight';
import { HighlightedCode } from '../../highlighted-code';
// Rows are keyed by the immutable line. Only the decoration and reference
// lens can change while this instance is mounted.
export const DiffLineContent = ({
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
  const old = syntaxSide === 'old' || line.newLine === null;
  const navigation = useContext(CodeNavigationContext);
  const number = old ? line.oldLine : line.newLine;
  let element!: HTMLElement;
  const code = (
    <code
      ref={element}
      data-nav-side={old ? 'old' : 'new'}
      data-nav-line={number}
    >
      <HighlightedCode
        code={element}
        text={line.text}
        tokens={syntax?.getTokens(line)}
        wordDiffSegments={syntax?.getWords(line, pairedLine) ?? null}
        rowId={rowId}
      />
    </code>
  );
  if (syntax) {
    // Highlighting only records demand. It does not read layout.
    const attach = syntax.lineRef(line, pairedLine);
    attach(element);
    onCleanup(() => attach(null));
  }
  return (
    <>
      {(() => {
        if (
          !navigation ||
          !number ||
          !navigation.mayHaveReferenceLens(line.text, old)
        )
          return code;
        return (
          <div class="relative">
            <ReferenceCodeLens
              navigation={navigation}
              line={number}
              old={old}
            />
            {code}
          </div>
        );
      })()}
    </>
  );
};
