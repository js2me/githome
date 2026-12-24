import { createRenderEffect, onCleanup, useContext } from 'solid-js';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import { ReferenceCodeLens } from '@/shared/ui/code-navigation/ui/components/reference-code-lens';
import { CodeNavigationContext } from '@/shared/ui/code-navigation/ui/context';
import { useDiffSyntaxHighlight } from '../../diff-syntax-highlight';
import { HighlightedCode } from '../../highlighted-code';
export const DiffLineContent = (_props: {
  line: DiffDisplayLine;
  pairedLine: DiffDisplayLine | null;
  rowId?: string;
  syntaxSide?: 'old' | 'new';
}) => {
  const syntax = useDiffSyntaxHighlight(_props.syntaxSide);
  const old = () => _props.syntaxSide === 'old' || _props.line.newLine === null;
  const navigation = useContext(CodeNavigationContext);
  const lineNumber = () => (old() ? _props.line.oldLine : _props.line.newLine);
  let element!: HTMLElement;
  const code = (
    <code
      ref={element}
      data-nav-side={old() ? 'old' : 'new'}
      data-nav-line={lineNumber()}
    >
      <HighlightedCode
        text={_props.line.text}
        tokens={syntax?.getTokens(_props.line)}
        wordDiffSegments={
          syntax?.getWords(_props.line, _props.pairedLine) ?? null
        }
        rowId={_props.rowId}
      />
    </code>
  );
  if (syntax) {
    // Highlighting only records demand. It does not read layout.
    createRenderEffect(() => {
      const attach = syntax.lineRef(_props.line, _props.pairedLine);
      attach(element);
      onCleanup(() => attach(null));
    });
  }
  return (
    <>
      {(() => {
        const number = lineNumber();
        if (
          !navigation ||
          !number ||
          !navigation.mayHaveReferenceLens(_props.line.text, old())
        )
          return code;
        return (
          <div class="relative">
            <ReferenceCodeLens
              navigation={navigation}
              line={number}
              old={old()}
            />
            {code}
          </div>
        );
      })()}
    </>
  );
};
