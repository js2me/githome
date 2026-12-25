import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import { ProjectResourcePageVM } from '../../model/vm';
export const CommitDetail = () => {
  const model = useViewModel(ProjectResourcePageVM);

  return (
    <Show when={!!model.projectId && model.connection && model.commit}>
      {(commit) => {
        const changes = createMemo(
          () => model.diff.data?.pages.flatMap(({ items }) => items) ?? [],
        );
        const filesHref = (file?: string) =>
          gitlabCommitFilesHref(
            model.projectId,
            model.connection!.id,
            commit().id,
            file,
          );

        return (
          <>
            <header class="space-y-2">
              <h2 class="break-words font-semibold text-2xl">
                {commit().title}
              </h2>
              <p class="flex flex-wrap items-center gap-2 text-fg-muted text-sm">
                <CommitFilesLink
                  sha={commit().id}
                  label={commit().short_id}
                  href={filesHref()}
                />
                {commit().author_name}
                {commit().committed_date && (
                  <Timestamp value={commit().committed_date} />
                )}
                <Link
                  className="text-fg-link hover:underline"
                  href={filesHref()}
                >
                  {t('common.files')}
                </Link>
              </p>
              {commit().message &&
                commit().message.trim() !== commit().title && (
                  <p class="whitespace-pre-wrap break-words text-sm">
                    {commit().message}
                  </p>
                )}
            </header>
            {model.diff.isLoading && (
              <StatusMessage>{t('common.loading')}</StatusMessage>
            )}
            {model.diff.error && (
              <StatusMessage error>{t('resources.diffError')}</StatusMessage>
            )}
            {changes().length > 0 && (
              <GitDiff
                changes={changes()}
                discussions={[]}
                canComment={false}
                isSubmittingComment={false}
                submitCommentError={null}
                onAddComment={async () => false}
                onClearSubmitError={() => undefined}
                headRef={commit().id}
                openFileHref={(change) =>
                  filesHref(
                    change.deleted_file ? change.old_path : change.new_path,
                  ) ?? null
                }
              />
            )}
            {model.diff.hasNextPage && (
              <button
                class="glass-control rounded-md px-3 py-2 text-sm"
                type="button"
                disabled={model.diff.isFetching}
                onClick={() => void model.diff.fetchNextPage()}
              >
                {t('environments.loadMore')}
              </button>
            )}
          </>
        );
      }}
    </Show>
  );
};
