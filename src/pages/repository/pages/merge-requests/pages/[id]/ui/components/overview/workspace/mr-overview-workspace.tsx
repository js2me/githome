import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/gitlab-markdown';
import { ReviewWorkspaceFrame } from '@/shared/ui/review-workspace/frame';
import { ReviewSegments } from '@/shared/ui/review-workspace/segments';
import { CodeReview } from '@/widgets/code-review';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { getGitlabCommitProps } from '../../changes/commit-review-props';
import { getGitlabReviewProps } from '../../changes/review-props';
import { MrDiscussionPanel } from '../../discussions/mr-discussion-panel';
import { MergeRequestHeader } from '../header/merge-request-header';
import { MrContextPanel } from '../metadata/mr-context-panel';
import { MrReviewActions } from '../mr-review-actions';
import { MrCommitList } from './mr-commit-list';
import { MrFilesSidebar } from './mr-files-sidebar';
import { MrOverviewChanges } from './mr-overview-changes';

export const MrOverviewWorkspace = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const detail = model.parentViewModel.mrInfo.detailView;
    if (!detail) return null;
    const { mergeRequest } = detail;
    const description = mergeRequest.description?.trim();
    const panels = [
      { id: 'description', label: t('review.description'), count: null },
      {
        id: 'discussion',
        label: t('workbench.discussion'),
        count: mergeRequest.user_notes_count || null,
      },
      {
        id: 'commits',
        label: t('workbench.commits'),
        count:
          model.commits.query.data?.pages[0]?.total ??
          (model.commits.items.length || null),
      },
    ] as const;

    return (
      <CodeReview
        {...(model.commits.selectedId
          ? getGitlabCommitProps(model)
          : getGitlabReviewProps(model))}
        treeNaturalWidthLimit={model.filesPane.autoTreeWidthLimit}
        onTreeWidthChange={
          model.filesPane.manualWidth
            ? undefined
            : model.filesPane.setNaturalWidth
        }
        fileTreeState={model.reviewSession.fileTree}
        layout={({ tree, content }) => (
          <ReviewWorkspaceFrame
            mobileFiles={model.mobileFiles}
            onAttach={model.attachReviewWorkspace}
            sidebar={<MrFilesSidebar model={model} tree={tree} />}
            header={<MergeRequestHeader model={model} />}
            panels={
              <ReviewSegments
                panels={panels}
                current={model.overviewPanel}
                onSelect={model.setOverviewPanel}
              />
            }
            overview={
              model.overviewPanel === 'description' ? (
                description ? (
                  <GitLabMarkdown {...model.markdownScope} text={description} />
                ) : (
                  <p className="mr-pane-message">
                    {t('workbench.noDescription')}
                  </p>
                )
              ) : model.overviewPanel === 'discussion' ? (
                <MrDiscussionPanel model={model} />
              ) : (
                <MrCommitList
                  model={model.commits}
                  onSelect={model.selectCommit}
                />
              )
            }
            review={<MrReviewActions model={model} />}
            context={<MrContextPanel model={model} />}
            changes={<MrOverviewChanges model={model} content={content} />}
          />
        )}
      />
    );
  },
);
