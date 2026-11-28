import { observer } from 'mobx-react-lite';
import { MrStateBadge } from '@/entities/gitlab-merge-requests';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import {
  REVIEWED_FILES_EMOJI,
  readReviewedFiles,
} from '@/shared/lib/reviewed-files/note';
import { Markdown, MarkdownBaseUrl } from '@/shared/ui/markdown';
import type { ForgeWorkspaceVM } from '../model/workspace';
import { BitbucketChanges } from './bitbucket/changes';
import { GithubChanges } from './github/changes';
import { GithubChecksPanel } from './github/ci/checks';
import { GithubManagePullRequest } from './github/pull-request/manage';
import { GithubPullMetadataPanel } from './github/pull-request/metadata';
import { GithubReviewActions } from './github/review-actions';
import { ForgeLoadMore } from './load-more';
import { ForgeQueryStatus } from './query-status';
import { ForgeTabs } from './tabs';

export const ForgeRequestDetails = observer(
  ({ model }: { model: ForgeWorkspaceVM }) => {
    const pullRequest = model.pullRequest.data;
    const comments = model.visibleComments;
    const mutation = model.createComment;
    const review = model.githubReview;
    const { showChanges } = model;
    const github = Boolean(model.payload.session.github);
    const changes = github ? (
      <GithubChanges model={review} includeReview={showChanges} />
    ) : (
      <BitbucketChanges model={model.bitbucketReview} />
    );
    const webUrl = pullRequest && parseWebUrl(pullRequest.webUrl);
    return (
      <div className="grid min-w-0 gap-4">
        <ForgeQueryStatus query={model.pullRequest} />
        {pullRequest && (
          <MarkdownBaseUrl.Provider value={webUrl?.href}>
            <h1 className="break-words font-bold text-xl">
              #{pullRequest.number} {pullRequest.title}
            </h1>
            <p className="break-all text-fg-muted text-sm">
              {pullRequest.author?.name} · {pullRequest.sourceBranch} →{' '}
              {pullRequest.targetBranch}
            </p>
            {Boolean(pullRequest.revision || github) && (
              <div className="flex flex-wrap items-center gap-3">
                <MrStateBadge
                  mergeRequest={{
                    state:
                      pullRequest.state === 'open'
                        ? 'opened'
                        : pullRequest.state,
                    draft: pullRequest.draft,
                  }}
                />
                <ForgeTabs
                  label={t('forge.pullRequests')}
                  tabs={[
                    {
                      label: t('workbench.overview'),
                      active: !showChanges,
                      onSelect: () => model.setChangesView(false),
                    },
                    {
                      label: t('review.changes'),
                      active: showChanges,
                      onSelect: () => model.setChangesView(true),
                    },
                  ]}
                />
              </div>
            )}
            {webUrl && (
              <a
                className="w-fit text-[var(--glass-accent)] underline"
                href={webUrl.href}
                target="_blank"
                rel="noreferrer"
              >
                {t('forge.openOnProvider')}
              </a>
            )}
            {showChanges ? (
              changes
            ) : (
              <>
                <Markdown text={pullRequest.description} />
                {github && (
                  <GithubManagePullRequest model={review.pullActions} />
                )}
                {github && <GithubPullMetadataPanel model={review.metadata} />}
                {github && pullRequest.revision && (
                  <GithubChecksPanel model={review.checks} />
                )}
                {github && pullRequest.revision && (
                  <GithubReviewActions model={review} />
                )}
                <h2 className="font-semibold text-lg">
                  {t('review.comments')}
                </h2>
                <ForgeQueryStatus query={model.comments} />
                {comments?.length === 0 && !model.comments.hasNextPage && (
                  <p>{t('forge.noComments')}</p>
                )}
                <ul className="grid gap-2">
                  {comments?.map((comment) => (
                    <li
                      className="glass-control rounded-lg p-3"
                      key={comment.id}
                    >
                      <p className="font-semibold text-sm">
                        {comment.author?.name}
                      </p>
                      <Markdown
                        text={
                          readReviewedFiles(comment.body)
                            ? REVIEWED_FILES_EMOJI
                            : comment.body
                        }
                      />
                    </li>
                  ))}
                </ul>
                <ForgeLoadMore query={model.comments} />
                <form
                  className="grid gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void model.submitComment();
                  }}
                >
                  <label className="grid gap-2">
                    {t('review.enterAComment')}
                    <textarea
                      className="glass-input w-full rounded-lg p-3"
                      disabled={mutation.isPending}
                      rows={3}
                      value={model.draft}
                      onChange={(event) => model.setDraft(event.target.value)}
                    />
                  </label>
                  {mutation.error && (
                    <p role="alert">{mutation.error.message}</p>
                  )}
                  <button
                    className="glass-primary w-fit rounded-lg px-3 py-2"
                    type="submit"
                    disabled={mutation.isPending || !model.draft.trim()}
                  >
                    {t('forge.postComment')}
                  </button>
                </form>
                {pullRequest.revision && changes}
              </>
            )}
          </MarkdownBaseUrl.Provider>
        )}
      </div>
    );
  },
);
