import { observer } from 'mobx-react-lite';
import { type CSSProperties, Fragment } from 'react';
import { codeFontSizeKey } from '@/shared/lib/code-view-preferences';
import { t } from '@/shared/lib/i18n';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffSyntaxHighlightProvider } from '../diff-syntax-highlight';
import { DiffRowFrame } from '../virtual-diff-body/diff-row-frame';
import { DiffSplitHunk } from './diff-split-hunk';
import { SplitDiffGap } from './split-diff-gap';

export const SplitDiffBody = observer(({ model }: { model: FileGitDiff }) => {
  const { comparison } = model;
  const { hunks, context } = comparison;
  const fontSize = codeFontSizeKey.value;

  return (
    <div
      data-split-diff
      className="min-w-0 bg-[var(--diff-canvas)] [--diff-split-number-width:4ch] sm:[--diff-split-number-width:6ch]"
    >
      <div
        ref={model.navigation.bodyRef}
        className="min-w-0"
        role="region"
        aria-label={model.meta.searchFilePath}
      >
        <DiffSyntaxHighlightProvider
          highlighting={comparison.highlighting}
          previousHighlighting={comparison.previousHighlighting}
          attach={comparison.attachHighlighting}
        >
          <table className="w-full table-fixed border-separate border-spacing-0">
            <colgroup>
              <col className="w-1/2" />
              <col className="w-1/2" />
            </colgroup>
            <thead className="sr-only">
              <tr>
                <th scope="col">{t('diff.before')}</th>
                <th scope="col">{t('diff.after')}</th>
              </tr>
            </thead>
            <tbody
              className="font-mono text-[var(--diff-code-text)] leading-[var(--diff-code-line-height)]"
              style={
                {
                  fontSize,
                  '--diff-code-font-size': `${fontSize}px`,
                } as CSSProperties
              }
            >
              {hunks?.map(({ header, rows }, index) => {
                const id = index === 0 ? 'top' : `between:${index - 1}`;
                const section = context.sections.get(id);
                const embedHeader =
                  section?.collapsed &&
                  !section.startRows.length &&
                  !section.endRows.length;
                return (
                  <Fragment key={header}>
                    <SplitDiffGap
                      model={context}
                      id={id}
                      header={embedHeader ? header : undefined}
                      file={model}
                    />
                    <DiffSplitHunk
                      header={embedHeader ? undefined : header}
                      rows={rows}
                      file={model}
                    />
                  </Fragment>
                );
              })}
              <SplitDiffGap model={context} id="bottom" file={model} />
              {comparison.reviewRows.orphanThreads.map(({ index, row }) => (
                <tr key={row.id}>
                  <td colSpan={2}>
                    <DiffRowFrame index={index} row={row} file={model} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DiffSyntaxHighlightProvider>
      </div>
    </div>
  );
});
