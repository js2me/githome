import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { LocalChangeCopyControls } from '@/features/local-changes/ui/components/copy-controls';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { ReviewCommitPicker } from '@/shared/ui/review-commit-picker/ui';
import { RequestReview } from '@/widgets/request-review/ui';
import { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { getGitlabCommitProps } from '../../changes/commit-review-props';
import { DiffReviewOptions } from '../../changes/diff-review-options';
import { DiffVersionPicker } from '../../changes/diff-version-picker';
import { getGitlabReviewProps } from '../../changes/review-props';
import { MrDiscussionPanel } from '../../discussions/mr-discussion-panel';
import { MergeRequestHeader } from '../header/merge-request-header';
import { MrContextPanel } from '../metadata/mr-context-panel';
import { MrReviewActions } from '../mr-review-actions';
import { MrPipelineLabel } from '../pipelines/mr-pipeline-label';
import { MrChatPanel } from './chat/mr-chat-panel';
import { MrCommitList } from './mr-commit-list';
export const MrOverviewWorkspace = () => {
  const model = useViewModel(MergeRequestDetailVM);

  const {
    commits,
    localChanges,
    parentViewModel: { mrInfo },
  } = model;
  const { gitDiff } = mrInfo;
  return (
    <Show when={mrInfo.detailView}>
      {(detail) => {
        const codeHref = () => {
          if (localChanges.active) return;
          const ref =
            commits.selectedId ||
            gitDiff.reviewDiff?.headRef ||
            (!gitDiff.showingPreviousDiff &&
              (detail().headRef || detail().mergeRequest.sha));
          return ref ? commits.filesHref(ref) : undefined;
        };
        const description = () => detail().mergeRequest.description?.trim();
        return (
          <RequestReview
            diff={
              localChanges.active
                ? {
                    revision: `local:${localChanges.selectedId}`,
                    fileTreeState: localChanges.fileTreeState,
                    onSelectFile: model.selectDiffFile,
                    inlineSearchOnTouch: true,
                    diff: {
                      changes: localChanges.changes,
                      discussions: [],
                      canComment: false,
                      isSubmittingComment: false,
                      submitCommentError: null,
                      onAddComment: async () => false,
                      onClearSubmitError: () => {},
                    },
                  }
                : {
                    ...(commits.selectedId
                      ? getGitlabCommitProps(model)
                      : getGitlabReviewProps(model)),
                    fileTreeState: model.reviewSession.fileTree,
                    inlineSearchOnTouch: true,
                  }
            }
            mobileFiles={model.mobileFiles}
            filesPane={model.filesPane}
            onAttach={model.attachReviewWorkspace}
            count={
              localChanges.active
                ? localChanges.fileCount
                : commits.selectedId
                  ? commits.changes.length
                  : (gitDiff.reviewDiff?.changes.length ?? null)
            }
            codeHref={codeHref()}
            changesActions={
              !localChanges.active &&
              !commits.selectedId && <DiffReviewOptions />
            }
            loading={
              !localChanges.active &&
              (commits.selectedId
                ? commits.query.isLoading || commits.diffQuery.isLoading
                : !gitDiff.reviewDiff?.complete && detail().isPreparingDiffs)
            }
            filters={
              localChanges.active ? (
                <LocalChangeCopyControls model={localChanges} />
              ) : (
                <>
                  <DiffVersionPicker
                    saved={gitDiff.showingPreviousDiff}
                    latest={!gitDiff.requiresLatestVersion}
                    comparisonLabel={
                      gitDiff.comparing
                        ? model.comparisonPicker.title
                        : undefined
                    }
                    loading={gitDiff.isLoading}
                    versions={detail().diffVersions}
                    selectedVersionId={detail().selectedDiffVersionId}
                    onSelectVersion={model.selectVersion}
                  />
                  <div class="inline-flex items-center gap-[5px]">
                    <ReviewCommitPicker
                      pickerRef={model.commitPicker}
                      query={commits.query}
                      selected={
                        commits.selectedId
                          ? {
                              sha: commits.selectedId,
                              label: commits.selected?.short_id,
                            }
                          : null
                      }
                      onOpen={() => commits.load()}
                      onReset={() => model.selectCommit(null)}
                    >
                      <MrCommitList
                        model={commits}
                        onSelect={model.selectCommit}
                        inPicker
                      />
                    </ReviewCommitPicker>
                    <MrPipelineLabel model={model.pipelines} />
                  </div>
                </>
              )
            }
            header={<MergeRequestHeader />}
            panel={model.overviewPanel}
            onSelectPanel={model.setOverviewPanel}
            discussionCount={detail().mergeRequest.user_notes_count || null}
            hasUnreadDiscussion={mrInfo.reviewedFiles.hasUnreadDiscussion}
            commitCount={
              model.metadata.metadata.data?.commitCount ?? commits.count
            }
            description={
              description() ? (
                <GitLabMarkdown
                  {...model.markdownScope}
                  text={description()!}
                />
              ) : undefined
            }
            discussion={<MrDiscussionPanel />}
            chat={window.githomeAi && <MrChatPanel />}
            chatBusy={model.reviewSession.chatBusy}
            commits={
              <div
                ref={(element) =>
                  bindElement(element, () => model.commitsPanel)
                }
                tabIndex={-1}
                role="region"
                aria-label={t('workbench.commits')}
              >
                <MrCommitList model={commits} onSelect={model.selectCommit} />
              </div>
            }
            review={<MrReviewActions />}
            context={<MrContextPanel />}
          />
        );
      }}
    </Show>
  );
};
