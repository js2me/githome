import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffContext } from '../../../model/side-by-side/context';
import { DiffExpandRow } from '../diff-rows/lines/diff-expand-row';
import { DiffSplitRow } from './diff-split-row';
export const SplitDiffGap = (props: {
  model: SplitDiffContext;
  id: string;
  header?: string;
  file: FileGitDiff;
}) => {
  const model = props.model;
  return (
    <Show when={model.sections.get(props.id)}>
      {(section) => (
        <>
          {section().startRows.map((row) => (
            <DiffSplitRow row={row} file={props.file} />
          ))}
          {section().collapsed && (
            <tr data-split-diff-gap={props.id}>
              <td colSpan={2}>
                <DiffExpandRow
                  gap={section().gap}
                  expandState={model.state}
                  isLoading={Boolean(model.loadingGapId)}
                  onExpand={model.expand}
                  hunkHeader={props.header}
                  split
                />
                {model.error?.id === props.id && (
                  <p role="status" class="px-3 text-fg-muted">
                    {t('diff.couldNotLoadDiff', {
                      v1: model.error.message,
                    })}
                  </p>
                )}
              </td>
            </tr>
          )}
          {section().endRows.map((row) => (
            <DiffSplitRow row={row} file={props.file} />
          ))}
        </>
      )}
    </Show>
  );
};
