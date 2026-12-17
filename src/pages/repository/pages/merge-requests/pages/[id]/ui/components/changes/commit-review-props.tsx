import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { CodeReviewProps } from '@/widgets/code-review/model/props';
import type { MergeRequestDetailVM } from '../../../model/merge-request-detail';

const ignore = () => {};
const rejectComment = async () => false;

export const getGitlabCommitProps = (
  model: MergeRequestDetailVM,
): CodeReviewProps => {
  const {
    commits,
    parentViewModel: { mrInfo: info },
  } = model;
  const { selected, diffQuery, changes } = commits;
  if (commits.query.isLoading || diffQuery.isLoading)
    return {
      status: <StatusMessage>{t('review.preparingDiff')}</StatusMessage>,
    };
  if (!selected) {
    return {
      status: (
        <div className="grid justify-items-start gap-2">
          <StatusMessage error>
            {commits.query.error?.message ?? t('workbench.commitUnavailable')}
          </StatusMessage>
          {commits.query.hasNextPage && (
            <button
              type="button"
              className="glass-control rounded-md px-2 py-1 text-xs"
              onClick={commits.loadMore}
            >
              {t('home.showMore')}
            </button>
          )}
        </div>
      ),
    };
  }
  return {
    revision: selected.id,
    navigation: model.fileNavigation,
    onSelectFile: model.selectFile,
    status: (
      <>
        <header className="mr-commit-header">
          <h2>{selected.title}</h2>
          <div className="text-fg-muted text-xs">
            {selected.author_name} ·{' '}
            <CommitFilesLink
              sha={selected.id}
              label={selected.short_id}
              href={commits.filesHref(selected.id)}
            />
          </div>
        </header>
        {diffQuery.error && (
          <StatusMessage error>{diffQuery.error.message}</StatusMessage>
        )}
      </>
    ),
    diff:
      changes.length > 0 || !diffQuery.error
        ? {
            changes,
            viewportLayout: model.reviewSession.layout(selected.id),
            sideBySideScope: model.sideBySideScope,
            discussions: [],
            canComment: false,
            isSubmittingComment: false,
            submitCommentError: null,
            onAddComment: rejectComment,
            onClearSubmitError: ignore,
            headRef: selected.id,
            baseRef: selected.parent_ids?.[0] ?? null,
            loadFileContent: info.loadDiffFileContent,
            loadFileImage: info.gitDiff.loadFileImage,
            markdownScope: model.markdownScope,
            navigationProjectId:
              info.mergeRequestDetail?.source_project_id ??
              model.markdownScope.projectId,
          }
        : undefined,
    footer: diffQuery.hasNextPage && (
      <button
        type="button"
        className="glass-control rounded-md px-2 py-1 text-xs"
        onClick={commits.loadMoreDiffs}
        disabled={diffQuery.isFetching}
      >
        {t('home.showMore')}
      </button>
    ),
  };
};
