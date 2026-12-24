import { createMemo, createUniqueId, Show } from 'solid-js';
import { Dynamic, Portal } from 'solid-js/web';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { type MessageKey, t } from '@/shared/lib/i18n';
import {
  ArrowRight,
  CircleCheck,
  Clock,
  CodeMerge,
  TriangleExclamation,
  Xmark,
} from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { MergeMode } from '../../../../model/merge/strategy';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrMergeBlockers } from './mr-merge-blockers';
import { MrMergeCommitPreview } from './mr-merge-commit-preview';
import { MrMergeFields } from './mr-merge-fields';
import './mr-merge-dialog.css';

const trainLabels = {
  action: 'review.addToMergeTrain',
  status: 'review.mergeViaTrain',
} as const;
const modeLabels = {
  immediate: {
    action: 'review.mergeDialogAction',
    status: 'review.mergeReady',
  },
  MERGE_TRAIN: trainLabels,
  ADD_TO_MERGE_TRAIN_WHEN_CHECKS_PASS: trainLabels,
  MERGE_WHEN_CHECKS_PASS: {
    action: 'review.enableAutoMerge',
    status: 'review.mergeAfterChecks',
  },
} satisfies Record<
  MergeMode,
  {
    action: MessageKey;
    status: MessageKey;
  }
>;
export const MrMergeDialog = (props: {
  model: MergeRequestDetailVM;
  mr: GitLabMergeRequestDC;
}) => {
  const model = props.model;
  const merge = model.merge;
  const titleId = createUniqueId();
  const checks = () => (props.mr.state === 'opened' ? merge.failedChecks : []);
  const cancelling = () => merge.options?.autoMergeEnabled === true;
  const immediate = () => merge.mode === 'immediate';
  const scheduled = () => merge.mode != null && !immediate();
  const pipelineStatus = () =>
    merge.options?.headPipeline?.status.toLowerCase() ?? '';
  const pipelineWarning = createMemo(
    () => immediate() && ['failed', 'canceled'].includes(pipelineStatus()),
  );
  const getModeIcon = () => (immediate() ? CircleCheck : Clock);
  const labels = createMemo(() =>
    cancelling()
      ? ({
          action: 'review.cancelAutoMerge',
          status: 'review.autoMergeEnabled',
        } as const)
      : merge.mode && modeLabels[merge.mode],
  );
  const statusLabel = () =>
    !pipelineWarning() && !merge.error && labels()?.status;
  const pendingLabel = () =>
    cancelling() ? 'common.loading' : 'review.merging';
  const count = () =>
    merge.options?.commitCount ??
    model.metadata.metadata.data?.commitCount ??
    model.commits.count;
  return (
    <Portal>
      <GlassDialog
        ref={merge.dialog}
        aria-labelledby={titleId}
        className="mr-merge-dialog"
        closeOnBackdrop={false}
        onClose={merge.onClosed}
        onCancel={(event) => {
          event.preventDefault();
          merge.close();
        }}
      >
        <div class="mr-merge-dialog__header">
          <div class="mr-merge-dialog__emblem">
            <CodeMerge className="size-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <h2 id={titleId}>
              {t('review.mergeDialogTitle', {
                iid: props.mr.iid,
              })}
            </h2>
            <p
              class="wrap-anywhere line-clamp-2 text-fg-muted text-sm"
              title={props.mr.title}
            >
              {props.mr.title}
            </p>
          </div>
          <button
            aria-label={t('common.close')}
            type="button"
            class="mr-merge-dialog__close"
            disabled={merge.busy}
            onClick={merge.close}
          >
            <Xmark className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div class="mr-merge-dialog__body">
          <div class="mr-merge-dialog__summary">
            <div class="mr-merge-dialog__branches">
              <div class="mr-merge-dialog__branch">
                <span>{t('review.mergeSourceBranch')}</span>
                <code>{props.mr.source_branch}</code>
              </div>
              <ArrowRight
                className="mr-merge-dialog__direction size-4"
                aria-hidden="true"
              />
              <div class="mr-merge-dialog__branch mr-merge-dialog__branch--target">
                <span>{t('review.mergeTargetBranch')}</span>
                <code>{props.mr.target_branch}</code>
              </div>
            </div>
            <MrMergeCommitPreview
              model={model.commits}
              expanded={merge.commitsExpanded}
              count={count()}
              disabled={merge.busy}
              onToggle={model.toggleMergeCommits}
              onOpenCommits={model.showMergeCommits}
            />
          </div>

          {merge.isLoading && (
            <StatusMessage className="mt-0">
              {t('review.checkingMerge')}
            </StatusMessage>
          )}
          {checks().length > 0 && (
            <MrMergeBlockers
              checks={checks()}
              waiting={scheduled() || cancelling()}
            />
          )}
          {scheduled() && (
            <StatusMessage className="mt-0">
              {t('review.mergeAfterGitLabChecks')}
            </StatusMessage>
          )}
          {pipelineWarning() && (
            <div class="mr-merge-dialog__warning" role="status">
              <TriangleExclamation
                className="size-4 shrink-0"
                aria-hidden="true"
              />
              <p>{t('review.mergeFailedPipelineWarning')}</p>
            </div>
          )}
          {merge.unavailableReason && (
            <StatusMessage className="mt-0">
              {t(merge.unavailableReason)}
            </StatusMessage>
          )}
          {merge.options && merge.mode && (
            <MrMergeFields model={merge} options={merge.options} />
          )}
        </div>

        <div class="mr-merge-dialog__footer">
          {merge.error && !merge.isLoading && (
            <div class="mr-merge-dialog__error">
              <p role="alert">{merge.error}</p>
              <button
                type="button"
                class="glass-control mr-merge-dialog__button"
                disabled={merge.busy}
                onClick={merge.refresh}
              >
                {t(merge.options ? 'pipelines.refresh' : 'common.retry')}
              </button>
            </div>
          )}
          <div class="mr-merge-dialog__actions">
            <Show when={statusLabel()}>
              {(status) => (
                <span class="mr-merge-dialog__state" data-ready={immediate()}>
                  <Dynamic
                    component={getModeIcon()}
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {t(status())}
                </span>
              )}
            </Show>
            <button
              type="button"
              class="glass-control mr-merge-dialog__button mr-merge-dialog__cancel"
              disabled={merge.busy}
              onClick={merge.close}
            >
              {t('common.cancel')}
            </button>
            <Show when={labels()}>
              {(mode) => (
                <button
                  type="button"
                  class={`${cancelling() ? 'glass-control mr-merge-dialog__cancel-auto' : 'glass-primary'} mr-merge-dialog__button`}
                  disabled={merge.busy}
                  onClick={merge.confirm}
                >
                  {!cancelling() && (
                    <CodeMerge className="size-4 shrink-0" aria-hidden="true" />
                  )}
                  {t(merge.busy ? pendingLabel() : mode().action)}
                </button>
              )}
            </Show>
          </div>
        </div>
      </GlassDialog>
    </Portal>
  );
};
