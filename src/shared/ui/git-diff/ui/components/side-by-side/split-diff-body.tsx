import type { JSX } from 'solid-js';
import { codeFontSizeKey } from '@/shared/lib/code-view-preferences';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived, styleSize } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffSyntaxHighlightProvider } from '../diff-syntax-highlight';
import { DiffRowFrame } from '../virtual-diff-body/diff-row-frame';
import { DiffSplitHunk } from './diff-split-hunk';
import { SplitDiffGap } from './split-diff-gap';
export const SplitDiffBody = ({ model }: { model: FileGitDiff }) => {
  const fontSize = derived(() => codeFontSizeKey.value);
  return (
    <div
      data-split-diff
      class="min-w-0 bg-[var(--diff-canvas)] [--diff-split-number-width:4ch] sm:[--diff-split-number-width:6ch]"
    >
      <div
        ref={(element) => bindElement(element, () => model.navigation.bodyRef)}
        class="min-w-0"
        role="region"
        aria-label={model.meta.searchFilePath}
      >
        <DiffSyntaxHighlightProvider
          highlighting={model.comparison.highlighting}
          previousHighlighting={model.comparison.previousHighlighting}
          attach={model.comparison.attachHighlighting}
        >
          <table class="w-full table-fixed border-separate border-spacing-0">
            <colgroup>
              <col class="w-1/2" />
              <col class="w-1/2" />
            </colgroup>
            <thead class="sr-only">
              <tr>
                <th scope="col">{t('diff.before')}</th>
                <th scope="col">{t('diff.after')}</th>
              </tr>
            </thead>
            <tbody
              class="font-mono text-[var(--diff-code-text)] leading-[var(--diff-code-line-height)]"
              style={
                {
                  'font-size': styleSize(fontSize.value),
                  '--diff-code-font-size': `${fontSize.value}px`,
                } as JSX.CSSProperties
              }
            >
              {model.comparison.hunks?.map(({ header, rows }, index) => {
                const id = index === 0 ? 'top' : `between:${index - 1}`;
                const section = model.comparison.context.sections.get(id);
                const embedHeader =
                  section?.collapsed &&
                  !section.startRows.length &&
                  !section.endRows.length;
                return (
                  <>
                    <SplitDiffGap
                      model={model.comparison.context}
                      id={id}
                      header={embedHeader ? header : undefined}
                      file={model}
                    />
                    <DiffSplitHunk
                      header={embedHeader ? undefined : header}
                      rows={rows}
                      file={model}
                    />
                  </>
                );
              })}
              <SplitDiffGap
                model={model.comparison.context}
                id="bottom"
                file={model}
              />
              {model.comparison.reviewRows.orphanThreads.map(
                ({ index, row }) => (
                  <tr>
                    <td colSpan={2}>
                      <DiffRowFrame index={index} row={row} file={model} />
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </DiffSyntaxHighlightProvider>
      </div>
    </div>
  );
};
