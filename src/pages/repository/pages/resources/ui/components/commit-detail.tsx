import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { ProjectResourcePageVM } from '../../model/vm';
import { CommitActionDialog } from './commit/action-dialog';
import { CommitHeader } from './commit/header';
import './commit/commit.css';

export const CommitDetail = () => {
  const model = useViewModel(ProjectResourcePageVM);
  const { commitInfo: info, diff } = model;
  const changes = createMemo(
    () => diff.data?.pages.flatMap(({ items }) => items) ?? [],
  );
  return (
    <Show when={!!model.projectId && model.connection && model.commit}>
      <CommitHeader />
      <CommitActionDialog />
      <Show when={diff.isLoading}>
        <StatusMessage>{t('common.loading')}</StatusMessage>
      </Show>
      <Show when={diff.error || !info.target}>
        <StatusMessage error>
          {t('resources.diffError')}
          {info.target && (
            <button
              type="button"
              class="gh-btn gh-btn-sm ms-2"
              onClick={() => void diff.refetch()}
            >
              {t('common.retry')}
            </button>
          )}
        </StatusMessage>
      </Show>
      <Show when={changes().length > 0}>
        <Show when={changes().some((file) => file.collapsed || file.too_large)}>
          <p role="status" class="gh-hint">
            {t('files.partialDiff')}
          </p>
        </Show>
        <GitDiff
          changes={changes()}
          discussions={[]}
          canComment={false}
          isSubmittingComment={false}
          submitCommentError={null}
          onAddComment={async () => false}
          onClearSubmitError={() => undefined}
          baseRef={info.revisions?.baseRef}
          headRef={info.revisions?.headRef}
          loadFileContent={info.revisions?.loadFileContent}
          loadFileImage={info.revisions?.loadFileImage}
          openFileHref={(change) =>
            info.fileHref(
              change.deleted_file ? change.old_path : change.new_path,
              change.deleted_file,
            ) ?? null
          }
        />
      </Show>
      <Show
        when={
          diff.data && !changes().length && !diff.error && !diff.hasNextPage
        }
      >
        <p role="status" class="gh-hint">
          {t('files.noChanges')}
        </p>
      </Show>
      <Show when={diff.hasNextPage}>
        <button
          class="gh-btn"
          type="button"
          disabled={diff.isFetching}
          onClick={() => void diff.fetchNextPage()}
        >
          {t('environments.loadMore')}
        </button>
      </Show>
    </Show>
  );
};
