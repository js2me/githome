import { createMemo, For, Show, useContext } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { ReviewAiThreads } from '../../ai/ui';
import { GitDiffFile } from './file/git-diff-file';
import { ReviewedDiffStack } from './file/reviewed-diff-stack';
import '../styles.css';
import {
  ActiveViewModelProvider,
  useCreateViewModel,
} from 'mobx-view-model-solid';
import { type GitDiffProps, GitDiffVM } from '../../model/vm';
import { DiffSearchContext } from './diff-search/diff-search-context';
export function GitDiffView(props: GitDiffProps) {
  const searchRegistration = useContext(DiffSearchContext);
  const model = useCreateViewModel(GitDiffVM, () => ({
    ...props,
    searchRegistration,
  }));
  const reviewed = createMemo(() =>
    model.visibleFiles.filter((file) => file.content.isInReviewedStack),
  );
  const stack = Symbol('reviewed files');
  const files = () => {
    const group = reviewed();
    if (!group.length) return model.visibleFiles;
    const anchor =
      group.find((file) => file.fileKey === model.reviewedStackAnchor) ??
      group[0];
    const result: (typeof anchor | typeof stack)[] = [];
    for (const file of model.visibleFiles) {
      if (file === anchor) result.push(stack, ...group);
      else if (!file.content.isInReviewedStack) result.push(file);
    }
    return result;
  };
  const hidden = () =>
    model.payload.hiddenFileKeys?.size === model.payload.changes.length;
  return (
    <ActiveViewModelProvider value={model}>
      <ReviewAiThreads model={model.aiDiscussions} />
      <Show
        when={model.payload.changes.length}
        fallback={
          <StatusMessage>
            {t('diff.noChangesFoundInThisMergeRequest')}
          </StatusMessage>
        }
      >
        {model.payload.fileReview && !hidden() && (
          <div class="mb-2 flex justify-end">
            <button
              class="glass-control rounded-md px-2.5 py-1.5 font-semibold text-xs disabled:opacity-50"
              type="button"
              disabled={!model.canCollapseViewedFiles}
              onClick={model.collapseViewedFiles}
            >
              {t('diff.collapseViewedFiles')}
            </button>
          </div>
        )}
        <div
          ref={(element) => bindElement(element, () => model.listRef)}
          class="git-diff flex flex-col gap-4 [overflow-anchor:none]"
        >
          <Show
            when={!hidden()}
            fallback={
              <StatusMessage>{t('review.allFileGroupsHidden')}</StatusMessage>
            }
          >
            <For each={files()}>
              {(file) =>
                file === stack ? (
                  <ReviewedDiffStack files={reviewed()} />
                ) : (
                  <GitDiffFile model={file} />
                )
              }
            </For>
          </Show>
        </div>
      </Show>
    </ActiveViewModelProvider>
  );
}
