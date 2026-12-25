import { createRenderEffect, onCleanup, useContext } from 'solid-js';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import { ReferenceCodeLens } from '@/shared/ui/code-navigation/ui/components/reference-code-lens';
import { CodeNavigationContext } from '@/shared/ui/code-navigation/ui/context';
import { useDiffSyntaxHighlight } from '../../diff-syntax-highlight';
import { HighlightedCode } from '../../highlighted-code';
export const DiffLineContent = (props: {
  line: DiffDisplayLine;
  pairedLine: DiffDisplayLine | null;
  rowId?: string;
  syntaxSide?: 'old' | 'new';
}) => {
  const { syntaxSide } = props;
  const syntax = useDiffSyntaxHighlight(syntaxSide);
  const old = () => syntaxSide === 'old' || props.line.newLine === null;
  const navigation = useContext(CodeNavigationContext);
  const number = () => (old() ? props.line.oldLine : props.line.newLine);
  let element!: HTMLElement;
  const code = (
    <code
      ref={element}
      data-nav-side={old() ? 'old' : 'new'}
      data-nav-line={number()}
    >
      <HighlightedCode
        code={element}
        text={props.line.text}
        tokens={syntax?.getTokens(props.line)}
        wordDiffSegments={
          syntax?.getWords(props.line, props.pairedLine) ?? null
        }
        rowId={props.rowId}
      />
    </code>
  );
  createRenderEffect(() => {
    // Highlighting only records demand. It does not read layout.
    const attach = syntax?.lineRef(props.line, props.pairedLine);
    attach?.(element);
    onCleanup(() => {
      attach?.(null);
      navigation?.clearHoverFor(element);
    });
  });
  return (
    <>
      {!navigation ||
      !number() ||
      !navigation.mayHaveReferenceLens(props.line.text, old()) ? (
        code
      ) : (
        <div class="relative">
          <ReferenceCodeLens
            navigation={navigation}
            line={number()!}
            old={old()}
          />
          {code}
        </div>
      )}
    </>
  );
};
