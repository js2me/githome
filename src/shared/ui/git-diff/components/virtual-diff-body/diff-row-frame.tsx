import { observer } from 'mobx-react-lite';
import {
  DIFF_COMMENT_FORM_HEIGHT,
  type VirtualDiffRow,
} from '@/shared/lib/diff/build-diff-virtual-rows';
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
    return (
      <>
        <div
          className={getDiffRowLayoutClassName(row)}
          data-diff-row-id={row.id}
        >
          <VirtualDiffRowView row={row} file={file} />
        </div>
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
