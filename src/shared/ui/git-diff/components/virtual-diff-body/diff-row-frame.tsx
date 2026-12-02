import { observer } from 'mobx-react-lite';
import {
  DIFF_COMMENT_FORM_HEIGHT,
  type VirtualDiffRow,
} from '@/shared/lib/diff/build-diff-virtual-rows';
import { DiffAiThread } from '../../ai/ui/thread';
import type { FileGitDiff } from '../../model/file-git-diff';
import { getDiffRowLayoutClassName } from './diff-row-layout';
import { VirtualDiffRowView } from './virtual-diff-row-view';

export const DiffRowFrame = observer(
  ({
    row,
    index,
    file,
  }: {
    row: VirtualDiffRow;
    index: number;
    file: FileGitDiff;
  }) => {
    const form = file.rows.commentForm;
    const ai = row.type === 'line' ? file.ai : undefined;
    const thread = ai?.lineThread;
    const anchor = ai?.lineAnchor;
    const showAi = row.type === 'line' && anchor?.endKey === row.lineKey;
    const discussions = file.parent.aiDiscussions;
    return (
      <>
        <div
          className={getDiffRowLayoutClassName(row)}
          data-diff-row-id={row.id}
        >
          <VirtualDiffRowView row={row} file={file} />
        </div>
        {showAi && thread && ai && (
          <div className="w-full min-w-full">
            <DiffAiThread
              thread={thread}
              anchor={anchor}
              onClose={ai.closeLine}
              onSubmit={() => void discussions.submit(thread)}
              onPublishComment={
                discussions.canPublishLineComment
                  ? () => void discussions.submit(thread, true)
                  : undefined
              }
            />
          </div>
        )}
        {form?.index === index && (
          <div className="w-full min-w-full" data-diff-row-id={form.id}>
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
        )}
      </>
    );
  },
);
