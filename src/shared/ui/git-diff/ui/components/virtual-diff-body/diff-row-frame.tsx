import { Show } from 'solid-js';
import {
  DIFF_COMMENT_FORM_HEIGHT,
  type VirtualDiffRow,
} from '@/shared/lib/diff/build-diff-virtual-rows';
import { DiffAiThread } from '../../../ai/ui/components/thread';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { getDiffRowLayoutClassName } from './diff-row-layout';
import { VirtualDiffRowView } from './virtual-diff-row-view';
export const DiffRowFrame = (props: {
  row: VirtualDiffRow;
  index: number;
  file: FileGitDiff;
  hideRow?: boolean;
}) => {
  const { file, hideRow } = props;
  const atAnchor = () => {
    const key = file.ai?.lineAnchor?.endKey;
    return key && props.row.type === 'line' && props.row.lineKey === key;
  };
  return (
    <>
      {!hideRow && (
        <div
          class={/* @once */ getDiffRowLayoutClassName(props.row)}
          data-diff-row-id={props.row.id}
        >
          <VirtualDiffRowView row={props.row} file={file} />
        </div>
      )}
      {atAnchor() && (
        <Show when={file.ai?.lineThread} keyed>
          {(thread) => (
            <div class="w-full min-w-full">
              <DiffAiThread
                thread={thread}
                anchor={file.ai?.lineAnchor ?? undefined}
                onClose={file.ai?.closeLine}
                onSubmit={() => void file.parent.aiDiscussions.submit(thread)}
              />
            </div>
          )}
        </Show>
      )}
      {file.rows.commentForm && file.rows.commentForm.index === props.index && (
        <div
          class="w-full min-w-full"
          data-diff-row-id={file.rows.commentForm.id}
        >
          <VirtualDiffRowView
            row={{
              type: 'comment-form',
              id: file.rows.commentForm.id,
              lineKey: file.rows.commentForm.lineKey,
              estimatedHeight: DIFF_COMMENT_FORM_HEIGHT,
            }}
            file={file}
          />
        </div>
      )}
    </>
  );
};
