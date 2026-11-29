import { observer } from 'mobx-react-lite';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { Markdown, MarkdownBaseUrl } from '@/shared/ui/markdown';
import { ReviewChangesPane } from '@/shared/ui/review-workspace/changes-pane';
import { ReviewCommitPicker } from '@/shared/ui/review-workspace/commit-picker';
import { ReviewFilesSidebar } from '@/shared/ui/review-workspace/files-sidebar';
import { ReviewWorkspaceFrame } from '@/shared/ui/review-workspace/frame';
import { ReviewSegments } from '@/shared/ui/review-workspace/segments';
import { CodeReview } from '@/widgets/code-review';
import type { ForgeWorkspaceVM } from '../../../model/workspace';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';
import { ForgeRequestDiscussion } from '../../request-discussion';
import { GithubChecksPanel } from '../ci/checks';
import { GithubCommitList } from '../commits/list';
import { getGithubCommitProps } from '../commits/review-props';
import { GithubManagePullRequest } from '../pull-request/manage';
import { GithubPullMetadataPanel } from '../pull-request/metadata';
import { GithubReviewActions } from '../review-actions';
import { getGithubReviewProps } from '../review-props';
import { GithubReviewHeader } from './review-header';

export const GithubReviewWorkspace = observer(
  ({ model }: { model: ForgeWorkspaceVM }) => {
    const request = model.pullRequest.data;
    const tab = model.githubNavigation.activeReview;
    if (!request || !tab) return <ForgeQueryStatus query={model.pullRequest} />;
    const review = model.githubReview;
    const { commits } = review;
    const { selectedSha } = commits;
    const props = selectedSha
      ? getGithubCommitProps(commits)
      : getGithubReviewProps(review, tab);
    const count = selectedSha
      ? (props.diff?.changes.length ?? 0)
      : (request.changedFiles ?? props.diff?.changes.length ?? 0);
    const changesQuery = selectedSha ? commits.changes : review.changes;
    const panels = [
      { id: 'description', label: t('review.description'), count: null },
      { id: 'discussion', label: t('workbench.discussion'), count: null },
      {
        id: 'commits',
        label: t('workbench.commits'),
        count: commits.history.hasNextPage
          ? null
          : (commits.history.data?.pages.reduce(
              (sum, page) => sum + page.items.length,
              0,
            ) ?? null),
      },
    ] as const;

    function selectCommit(sha: string | null) {
      if (!tab) return;
      commits.select(sha);
      tab.revealChanges();
    }

    return (
      <MarkdownBaseUrl.Provider value={parseWebUrl(request.webUrl)?.href}>
        <CodeReview
          {...props}
          treeNaturalWidthLimit={tab.filesPane.autoTreeWidthLimit}
          onTreeWidthChange={
            tab.filesPane.manualWidth
              ? undefined
              : tab.filesPane.setNaturalWidth
          }
          fileTreeState={tab.fileTree}
          onSelectFile={tab.selectFile}
          treeFooter={<ForgeLoadMore query={changesQuery} />}
          layout={({ tree, content }) => (
            <ReviewWorkspaceFrame
              mobileFiles={tab.mobileFiles}
              onAttach={tab.attach}
              sidebar={
                <ReviewFilesSidebar
                  mobileFiles={tab.mobileFiles}
                  filesPane={tab.filesPane}
                  count={count}
                  tree={tree}
                  filters={
                    request.revision && (
                      <ReviewCommitPicker
                        pickerRef={tab.commitPicker}
                        selected={selectedSha?.slice(0, 7) ?? null}
                        onReset={() => selectCommit(null)}
                      >
                        <GithubCommitList
                          model={commits}
                          onSelect={selectCommit}
                        />
                      </ReviewCommitPicker>
                    )
                  }
                />
              }
              header={<GithubReviewHeader model={model} request={request} />}
              panels={
                <ReviewSegments
                  panels={panels}
                  current={tab.overviewPanel}
                  onSelect={tab.selectPanel}
                />
              }
              overview={
                tab.overviewPanel === 'description' ? (
                  request.description.trim() ? (
                    <Markdown text={request.description} />
                  ) : (
                    <p className="mr-pane-message">
                      {t('workbench.noDescription')}
                    </p>
                  )
                ) : tab.overviewPanel === 'discussion' ? (
                  <ForgeRequestDiscussion model={model} />
                ) : (
                  <GithubCommitList model={commits} onSelect={selectCommit} />
                )
              }
              context={
                <>
                  <GithubManagePullRequest model={review.pullActions} />
                  <GithubPullMetadataPanel model={review.metadata} />
                  {request.revision && (
                    <GithubChecksPanel model={review.checks} />
                  )}
                  {request.revision && <GithubReviewActions model={review} />}
                </>
              }
              changes={
                <ReviewChangesPane
                  count={count}
                  loading={changesQuery.isLoading}
                  content={content}
                />
              }
            />
          )}
        />
      </MarkdownBaseUrl.Provider>
    );
  },
);
