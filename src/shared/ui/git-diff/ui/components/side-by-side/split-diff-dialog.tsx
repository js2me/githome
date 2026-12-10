import { Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { type CSSProperties, Fragment, useId } from 'react';
import { codeFontSizeKey } from '@/shared/lib/code-view-preferences';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffSyntaxHighlightProvider } from '../diff-syntax-highlight';
import { DiffSplitHunk } from './diff-split-hunk';
import { SplitDiffGap } from './split-diff-gap';
import { SplitDiffStatus } from './split-diff-status';
import { SplitDiffVersions } from './split-diff-versions';

const showDialog = (dialog: HTMLDialogElement | null) => {
  if (dialog && !dialog.open) dialog.showModal();
};

export const SplitDiffDialog = observer(({ model }: { model: FileGitDiff }) => {
  const titleId = useId();
  const { comparison } = model;
  const { filePath, version, hunks, context } = comparison;
  const fontSize = codeFontSizeKey.value;

  return (
    <GlassDialog
      ref={showDialog}
      aria-labelledby={titleId}
      onClose={comparison.close}
      className="h-[calc(100dvh-1rem)] max-h-none w-[calc(100%-1rem)] max-w-none overflow-hidden border border-border-default p-0 sm:h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)]"
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 flex-wrap items-center gap-3 border-border-default border-b px-3 py-2 sm:flex-nowrap">
          <h2
            id={titleId}
            className="flex min-w-0 flex-1 items-baseline gap-3 text-sm"
          >
            <span className="shrink-0 font-semibold">
              {t('diff.sideBySide')}
            </span>
            <span className="truncate font-mono" title={filePath}>
              {filePath}
            </span>
          </h2>
          <SplitDiffVersions model={comparison} />
          <form method="dialog">
            <button
              type="submit"
              aria-label={t('common.close')}
              title={t('common.close')}
              className="glass-control grid size-8 cursor-pointer place-items-center rounded-md"
            >
              <Xmark className="size-4" aria-hidden />
            </button>
          </form>
        </header>

        {hunks?.length ? (
          <div
            key={version?.id ?? 'latest'}
            className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[var(--diff-canvas)]"
            role="region"
            aria-labelledby={titleId}
            tabIndex={0}
          >
            <DiffSyntaxHighlightProvider
              highlighting={comparison.highlighting}
              previousHighlighting={comparison.previousHighlighting}
              attach={comparison.attachHighlighting}
            >
              <table className="w-full table-fixed border-separate border-spacing-0">
                <thead className="sticky top-0 bg-[var(--diff-header-bg)] text-sm">
                  <tr>
                    <th
                      scope="col"
                      className="border-[var(--diff-border)] border-r border-b p-2"
                    >
                      {t('diff.before')}
                    </th>
                    <th
                      scope="col"
                      className="border-[var(--diff-border)] border-b p-2"
                    >
                      {t('diff.after')}
                    </th>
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
                  {hunks.map(({ header, rows }, index) => {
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
                        />
                        <DiffSplitHunk
                          header={embedHeader ? undefined : header}
                          rows={rows}
                        />
                      </Fragment>
                    );
                  })}
                  <SplitDiffGap model={context} id="bottom" />
                </tbody>
              </table>
            </DiffSyntaxHighlightProvider>
          </div>
        ) : (
          <SplitDiffStatus model={comparison} />
        )}
      </div>
    </GlassDialog>
  );
});
