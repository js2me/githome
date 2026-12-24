import {
  DIFF_COMMENT_FORM_HEIGHT,
  type VirtualDiffRow,
} from '@/shared/lib/diff/build-diff-virtual-rows';
import { DiffAiThread } from '../../../ai/ui/components/thread';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { getDiffRowLayoutClassName } from './diff-row-layout';
import { VirtualDiffRowView } from './virtual-diff-row-view';
export const DiffRowFrame = (_props: {
  row: VirtualDiffRow;
  index: number;
  file: FileGitDiff;
  hideRow?: boolean;
}) => {
  const { row, file, hideRow } = _props;
  const layout = getDiffRowLayoutClassName(row);
  const rowId = row.id;
  return (
    <>
      {!hideRow && (
        <div class={layout} data-diff-row-id={rowId}>
          <VirtualDiffRowView row={row} file={file} />
        </div>
      )}
      {(() => {
        if (row.type !== 'line' || !row.lineKey) return null;
        const ai = file.ai;
        const anchor = ai?.lineAnchor;
        if (!ai || anchor?.endKey !== row.lineKey) return null;
        const thread = ai.lineThread;
        return (
          thread && (
            <div class="w-full min-w-full">
              <DiffAiThread
                thread={thread}
                anchor={anchor}
                onClose={ai.closeLine}
                onSubmit={() => void file.parent.aiDiscussions.submit(thread)}
              />
            </div>
          )
        );
      })()}
      {(() => {
        const form = file.rows.commentForm;
        if (!form || form.index !== _props.index) return null;
        return (
          <div class="w-full min-w-full" data-diff-row-id={form.id}>
            <VirtualDiffRowView
              row={{
                type: 'comment-form',
                id: form.id,
                lineKey: form.lineKey,
                estimatedHeight: DIFF_COMMENT_FORM_HEIGHT,
              }}
              file={file}
            />
          </div>
        );
      })()}
    </>
  );
};
