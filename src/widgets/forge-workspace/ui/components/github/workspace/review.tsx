import { observer } from 'mobx-react-lite';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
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

export const GithubReviewWorkspace = observer(
  ({ model }: { model: ForgeWorkspaceVM }) => {
    const request = model.pullRequest.data;
    const tab = model.githubNavigation.activeReview;
    if (!request || !tab) return <ForgeQueryStatus query={model.pullRequest} />;
    const review = model.githubReview;
    const { commits } = review;
    const { selectedSha } = commits;
    const codeRef = selectedSha ?? request.revision?.head;
    const props = selectedSha
      ? getGithubCommitProps(commits)
      : getGithubReviewProps(review, tab);
    const loadedCount = props.diff?.changes.length ?? 0;
    const changesQuery = selectedSha ? commits.changes : review.changes;
    const selectCommit = (sha: string | null) => {
      commits.select(sha);
      tab.revealChanges();
    };
    const commitList = (
      <GithubCommitList model={commits} onSelect={selectCommit} />
    );

    return (
      <MarkdownBaseUrl.Provider value={parseWebUrl(request.webUrl)?.href}>
        <RequestReview
          diff={{
            ...props,
            fileTreeState: tab.fileTree,
            onSelectFile: tab.selectFile,
            treeFooter: <ForgeLoadMore query={changesQuery} />,
          }}
          mobileFiles={tab.mobileFiles}
          filesPane={tab.filesPane}
          onAttach={tab.attach}
          count={
            selectedSha ? loadedCount : (request.changedFiles ?? loadedCount)
          }
          codeHref={codeRef ? review.commitFilesHref(codeRef) : undefined}
          loading={changesQuery.isLoading}
          filters={
            request.revision && (
              <ReviewCommitPicker
                pickerRef={tab.commitPicker}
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
          header={<GithubReviewHeader model={model} request={request} />}
          panel={tab.overviewPanel}
          onSelectPanel={tab.selectPanel}
          discussionCount={request.discussionCount || null}
          commitCount={
            request.commitCount ??
            (commits.history.hasNextPage
              ? null
              : (commits.history.data?.pages.reduce(
                  (sum, page) => sum + page.items.length,
                  0,
                ) ?? null))
          }
          description={
            request.description.trim() ? (
              <Markdown text={request.description} />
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
  },
);
