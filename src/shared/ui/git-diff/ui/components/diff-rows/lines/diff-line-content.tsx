import { useContext } from 'solid-js';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import { bindElement, derived } from '@/shared/lib/solid/dom';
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
  const old = derived(
    () => _props.syntaxSide === 'old' || _props.line.newLine === null,
  );
  const navigation = useContext(CodeNavigationContext);
  const lineNumber = derived(() =>
    old.value ? _props.line.oldLine : _props.line.newLine,
  );
  const code = (
    <code
      data-nav-side={old.value ? 'old' : 'new'}
      data-nav-line={lineNumber.value}
      ref={(element) =>
        bindElement(element, () =>
          syntax?.lineRef(_props.line, _props.pairedLine),
        )
      }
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
  return (
    <>
      {(() => {
        if (
          !navigation ||
          !lineNumber.value ||
          !navigation.mayHaveReferenceLens(_props.line.text, old.value)
        )
          return code;
        return (
          <div class="relative">
            <ReferenceCodeLens
              navigation={navigation}
              line={lineNumber.value}
              old={old.value}
            />
            {code}
          </div>
        );
      })()}
    </>
  );
};
