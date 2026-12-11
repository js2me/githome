import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { getSplitDiffRowKey } from '../../../model/side-by-side/align-lines';
import type { SplitDiffContext } from '../../../model/side-by-side/context';
import { DiffExpandRow } from '../diff-rows/lines/diff-expand-row';
import { DiffSplitRow } from './diff-split-row';

export const SplitDiffGap = observer(
  ({
    model,
    id,
    header,
    file,
  }: {
    model: SplitDiffContext;
    id: string;
    header?: string;
    file: FileGitDiff;
  }) => {
    const section = model.sections.get(id);
    if (!section) return null;
    const error = model.error;
    return (
      <>
        {section.startRows.map((row) => (
          <DiffSplitRow key={getSplitDiffRowKey(row)} row={row} file={file} />
        ))}
        {section.collapsed && (
          <tr data-split-diff-gap={id}>
            <td colSpan={2}>
              <DiffExpandRow
                gap={section.gap}
                expandState={model.state}
                isLoading={Boolean(model.loadingGapId)}
                onExpand={model.expand}
                hunkHeader={header}
                split
              />
              {error?.id === id && (
                <p role="status" className="px-3 text-fg-muted">
                  {t('diff.couldNotLoadDiff', { v1: error.message })}
                </p>
              )}
            </td>
          </tr>
        )}
        {section.endRows.map((row) => (
          <DiffSplitRow key={getSplitDiffRowKey(row)} row={row} file={file} />
        ))}
      </>
    );
  },
);
