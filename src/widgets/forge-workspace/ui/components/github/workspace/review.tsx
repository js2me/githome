import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { derived } from '@/shared/lib/solid/dom';
import { MarkdownBaseUrl } from '@/shared/ui/markdown/model/context';
import { Markdown } from '@/shared/ui/markdown/ui';
import { ReviewCommitPicker } from '@/shared/ui/review-commit-picker/ui';
import { RequestReview } from '@/widgets/request-review/ui';
import type { ForgeWorkspaceVM } from '../../../../model/vm';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';
import { ForgeRequestDiscussion } from '../../request-discussion';
import { GithubPipelines } from '../ci/pipelines';
import { GithubCommitList } from '../commits/list';
import { getGithubCommitProps } from '../commits/review-props';
import { GithubPullMetadataPanel } from '../pull-request/metadata';
import { GithubReviewActions } from '../review-actions';
import { getGithubReviewProps } from '../review-props';
import { GithubReviewHeader } from './review-header';
export const GithubReviewWorkspace = ({
  model,
}: {
  model: ForgeWorkspaceVM;
}) => {
  const request = derived(() => model.pullRequest.data);
  const tab = derived(() => model.githubNavigation.activeReview);
  return (
    <>
      {(() => {
        if (!request.value || !tab.value)
          return <ForgeQueryStatus query={model.pullRequest} />;
        const review = model.githubReview;
        const { commits } = review;
        const { selectedSha } = commits;
        const codeRef = selectedSha ?? request.value.revision?.head;
        const props = selectedSha
          ? getGithubCommitProps(commits)
          : getGithubReviewProps(review, tab.value);
        const loadedCount = props.diff?.changes.length ?? 0;
        const changesQuery = selectedSha ? commits.changes : review.changes;
        const selectCommit = (sha: string | null) => {
          commits.select(sha);
          tab.value!.revealChanges();
        };
        const commitList = (
          <GithubCommitList model={commits} onSelect={selectCommit} />
        );
        return (
          <MarkdownBaseUrl.Provider
            value={parseWebUrl(request.value.webUrl)?.href}
          >
            <RequestReview
              diff={{
                ...props,
                fileTreeState: tab.value.fileTree,
                onSelectFile: tab.value.selectFile,
                treeFooter: <ForgeLoadMore query={changesQuery} />,
              }}
              mobileFiles={tab.value.mobileFiles}
              filesPane={tab.value.filesPane}
              onAttach={tab.value.attach}
              count={
                selectedSha
                  ? loadedCount
                  : (request.value.changedFiles ?? loadedCount)
              }
              codeHref={codeRef ? review.commitFilesHref(codeRef) : undefined}
              loading={changesQuery.isLoading}
              filters={
                request.value.revision && (
                  <ReviewCommitPicker
                    pickerRef={tab.value.commitPicker}
                    query={commits.history}
                    selected={
                      selectedSha
                        ? {
                            sha: selectedSha,
                            label: selectedSha.slice(0, 7),
                          }
                        : null
                    }
                    onReset={() => selectCommit(null)}
                  >
                    <GithubCommitList
                      model={commits}
                      onSelect={selectCommit}
                      inPicker
                    />
                  </ReviewCommitPicker>
                )
              }
              header={
                <GithubReviewHeader model={model} request={request.value} />
              }
              panel={tab.value.overviewPanel}
              onSelectPanel={tab.value.selectPanel}
              discussionCount={request.value.discussionCount || null}
              commitCount={
                request.value.commitCount ??
                (commits.history.hasNextPage
                  ? null
                  : (commits.history.data?.pages.reduce(
                      (sum, page) => sum + page.items.length,
                      0,
                    ) ?? null))
              }
              description={
                request.value.description.trim() ? (
                  <Markdown text={request.value.description} />
                ) : undefined
              }
              discussion={<ForgeRequestDiscussion model={model} />}
              commits={commitList}
              review={<GithubReviewActions model={review} />}
              context={
                <>
                  <GithubPullMetadataPanel model={review.metadata} />
                  <GithubPipelines model={review.checks} />
                </>
              }
            />
          </MarkdownBaseUrl.Provider>
        );
      })()}
    </>
  );
};
