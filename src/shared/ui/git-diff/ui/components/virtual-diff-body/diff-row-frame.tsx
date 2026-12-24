import {
  DIFF_COMMENT_FORM_HEIGHT,
  type VirtualDiffRow,
} from '@/shared/lib/diff/build-diff-virtual-rows';
import { derived } from '@/shared/lib/solid/dom';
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
  const form = derived(() => _props.file.rows.commentForm);
  const ai = derived(() =>
    _props.row.type === 'line' ? _props.file.ai : undefined,
  );
  const thread = derived(() => ai.value?.lineThread);
  const anchor = derived(() => ai.value?.lineAnchor);
  const showAi = derived(
    () =>
      _props.row.type === 'line' && anchor.value?.endKey === _props.row.lineKey,
  );
  const discussions = derived(() => _props.file.parent.aiDiscussions);
  return (
    <>
      {!_props.hideRow && (
        <div
          class={getDiffRowLayoutClassName(_props.row)}
          data-diff-row-id={_props.row.id}
        >
          <VirtualDiffRowView row={_props.row} file={_props.file} />
        </div>
      )}
      {showAi.value && thread.value && ai.value && (
        <div class="w-full min-w-full">
          <DiffAiThread
            thread={thread.value}
            anchor={anchor.value}
            onClose={ai.value.closeLine}
            onSubmit={() => void discussions.value.submit(thread.value!)}
          />
        </div>
      )}
      {form.value?.index === _props.index && (
        <div class="w-full min-w-full" data-diff-row-id={form.value.id}>
          <VirtualDiffRowView
            row={{
              type: 'comment-form',
              id: form.value.id,
              lineKey: form.value.lineKey,
              estimatedHeight: DIFF_COMMENT_FORM_HEIGHT,
            }}
            file={_props.file}
          />
        </div>
      )}
    </>
  );
};
