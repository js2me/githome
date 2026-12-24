import { Show } from 'solid-js';
import { LocalChangeCopyControls } from '@/features/local-changes/ui/components/copy-controls';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { ReviewCommitPicker } from '@/shared/ui/review-commit-picker/ui';
import { RequestReview } from '@/widgets/request-review/ui';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { getGitlabCommitProps } from '../../changes/commit-review-props';
import { DiffVersionPicker } from '../../changes/diff-version-picker';
import { getGitlabReviewProps } from '../../changes/review-props';
import { MrDiscussionPanel } from '../../discussions/mr-discussion-panel';
import { MergeRequestHeader } from '../header/merge-request-header';
import { MrContextPanel } from '../metadata/mr-context-panel';
import { MrReviewActions } from '../mr-review-actions';
import { MrPipelineLabel } from '../pipelines/mr-pipeline-label';
import { MrChatPanel } from './chat/mr-chat-panel';
import { MrCommitList } from './mr-commit-list';
export const MrOverviewWorkspace = ({
  model,
}: {
  model: MergeRequestDetailVM;
}) => {
  const detail = derived(() => model.parentViewModel.mrInfo.detailView);

  const mergeRequest = () => detail.value!.mergeRequest;
  const { commits, localChanges } = model;
  const selectedId = () => commits.selectedId;
  const selected = () => commits.selected;
  const displayed = () => model.parentViewModel.mrInfo.gitDiff.reviewDiff;
  const codeRef = () =>
    selectedId() ||
    displayed()?.headRef ||
    (!model.parentViewModel.mrInfo.gitDiff.showingPreviousDiff
      ? detail.value!.headRef || mergeRequest().sha
      : undefined);
  const description = () => mergeRequest().description?.trim();
  return (
    <Show when={detail.value}>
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
                ...(selectedId()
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
            : selectedId()
              ? commits.changes.length
              : (displayed()?.changes.length ?? null)
        }
        codeHref={
          !localChanges.active && codeRef()
            ? commits.filesHref(codeRef()!)
            : undefined
        }
        loading={
          !localChanges.active &&
          (selectedId()
            ? commits.query.isLoading || commits.diffQuery.isLoading
            : !displayed()?.complete && detail.value!.isPreparingDiffs)
        }
        filters={
          localChanges.active ? (
            <LocalChangeCopyControls model={localChanges} />
          ) : (
            <>
              <DiffVersionPicker
                saved={model.parentViewModel.mrInfo.gitDiff.showingPreviousDiff}
                versions={detail.value!.diffVersions}
                selectedVersionId={detail.value!.selectedDiffVersionId}
                onSelectVersion={model.selectVersion}
              />
              <div class="inline-flex items-center gap-[5px]">
                <ReviewCommitPicker
                  pickerRef={model.commitPicker}
                  query={commits.query}
                  selected={
                    selectedId()
                      ? {
                          sha: selectedId()!,
                          label: selected()?.short_id,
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
        header={<MergeRequestHeader model={model} />}
        panel={model.overviewPanel}
        onSelectPanel={model.setOverviewPanel}
        discussionCount={mergeRequest().user_notes_count || null}
        hasUnreadDiscussion={
          model.parentViewModel.mrInfo.reviewedFiles.hasUnreadDiscussion
        }
        commitCount={model.metadata.metadata.data?.commitCount ?? commits.count}
        description={
          description() ? (
            <GitLabMarkdown {...model.markdownScope} text={description()!} />
          ) : undefined
        }
        discussion={<MrDiscussionPanel model={model} />}
        chat={window.githomeAi && <MrChatPanel model={model} />}
        chatBusy={model.reviewSession.chatBusy}
        commits={
          <div
            ref={(element) => bindElement(element, () => model.commitsPanel)}
            tabIndex={-1}
            role="region"
            aria-label={t('workbench.commits')}
          >
            <MrCommitList model={commits} onSelect={model.selectCommit} />
          </div>
        }
        review={<MrReviewActions model={model} />}
        context={<MrContextPanel model={model} />}
      />{' '}
    </Show>
  );
};
