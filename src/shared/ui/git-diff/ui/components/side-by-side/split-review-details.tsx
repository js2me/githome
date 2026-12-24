import { derived } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import type { SplitReviewLine } from '../../../model/side-by-side/review-rows';
import { DiffRowFrame } from '../virtual-diff-body/diff-row-frame';
export const SplitReviewDetails = (_props: {
  file: FileGitDiff;
  line: SplitReviewLine;
}) => {
  const form = derived(() => _props.file.rows.commentForm);
  const ai = derived(() => _props.file.ai);
  const showAi = derived(
    () =>
      _props.line.row.lineKey &&
      ai.value?.lineAnchor?.endKey === _props.line.row.lineKey,
  );
  const showLineExtras = derived(
    () => showAi.value || form.value?.index === _props.line.index,
  );
  const visibleThreads = derived(() =>
    _props.line.threads.filter(
      (thread) =>
        _props.file.rows.isThreadExpanded(thread.row.thread) ||
        form.value?.index === thread.index,
    ),
  );
  return (
    <>
      {(() => {
        if (!showLineExtras.value && !visibleThreads.value.length) return null;
        return (
          <tr>
            <td colSpan={2}>
              {showLineExtras.value && (
                <DiffRowFrame
                  file={_props.file}
                  row={_props.line.row}
                  index={_props.line.index}
                  hideRow
                />
              )}
              {visibleThreads.value.map((thread) => (
                <DiffRowFrame file={_props.file} {...thread} />
              ))}
            </td>
          </tr>
        );
      })()}
    </>
  );
};
