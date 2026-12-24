import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitDiffContext } from '../../../model/side-by-side/context';
import { DiffExpandRow } from '../diff-rows/lines/diff-expand-row';
import { DiffSplitRow } from './diff-split-row';
export const SplitDiffGap = (_props: {
  model: SplitDiffContext;
  id: string;
  header?: string;
  file: FileGitDiff;
}) => {
  const model = _props.model;
  const section = derived(() => model.sections.get(_props.id));
  return (
    <>
      {(() => {
        if (!section.value) return null;
        const error = model.error;
        return (
          <>
            {section.value.startRows.map((row) => (
              <DiffSplitRow row={row} file={_props.file} />
            ))}
            {section.value.collapsed && (
              <tr data-split-diff-gap={_props.id}>
                <td colSpan={2}>
                  <DiffExpandRow
                    gap={section.value.gap}
                    expandState={model.state}
                    isLoading={Boolean(model.loadingGapId)}
                    onExpand={model.expand}
                    hunkHeader={_props.header}
                    split
                  />
                  {error?.id === _props.id && (
                    <p role="status" class="px-3 text-fg-muted">
                      {t('diff.couldNotLoadDiff', {
                        v1: error.message,
                      })}
                    </p>
                  )}
                </td>
              </tr>
            )}
            {section.value.endRows.map((row) => (
              <DiffSplitRow row={row} file={_props.file} />
            ))}
          </>
        );
      })()}
    </>
  );
};
