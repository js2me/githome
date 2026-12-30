import { createMemo, For, Show, useContext } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Layers } from '@/shared/lib/solid/icons';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { ReviewAiThreads } from '../../ai/ui';
import { GitDiffFile } from './file/git-diff-file';
import { ReviewedDiffStack } from './file/reviewed-diff-stack';
import { FilePager } from './paging/file-pager';
import { FileViewToggle } from './paging/file-view-toggle';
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
    const current = model.pager.current;
    if (current) return [current];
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
        {(model.payload.fileReview || model.pager.available) && !hidden() && (
          <div class="git-diff-view-tools mb-2 flex min-w-0 flex-wrap items-center justify-end gap-2">
            {model.pager.available && (
              <div class="me-auto">
                <FileViewToggle />
              </div>
            )}
            {model.pager.enabled ? (
              <FilePager />
            ) : (
              model.payload.fileReview && (
                <button
                  class="glass-control git-diff-stack-toggle inline-flex h-8 items-center justify-center rounded-md px-2.5 font-semibold text-xs disabled:opacity-50"
                  type="button"
                  aria-label={t('diff.collapseViewedFiles')}
                  title={t('diff.collapseViewedFiles')}
                  disabled={!model.canCollapseViewedFiles}
                  onClick={model.collapseViewedFiles}
                >
                  <Layers className="hidden size-4" aria-hidden="true" />
                  <span>{t('diff.collapseViewedFiles')}</span>
                </button>
              )
            )}
          </div>
        )}
        <div
          ref={(element) => bindElement(element, () => model.listRef)}
          class="git-diff flex flex-col gap-4 [overflow-anchor:none]"
          data-single-file={model.pager.current ? '' : undefined}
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
            {model.pager.current && <FilePager footer />}
          </Show>
        </div>
      </Show>
    </ActiveViewModelProvider>
  );
}
