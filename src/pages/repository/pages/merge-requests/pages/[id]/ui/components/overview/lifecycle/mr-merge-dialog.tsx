import { createUniqueId } from 'solid-js';
import { Dynamic, Portal } from 'solid-js/web';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const MrMergeDialog = (_props: {
  model: MergeRequestDetailVM;
  mr: GitLabMergeRequestDC;
}) => {
  const model = _props.model;
  const titleId = createUniqueId();
  const checks = derived(() =>
    _props.mr.state === 'opened' ? model.merge.failedChecks : [],
  );
  const cancelling = derived(
    () => model.merge.options?.autoMergeEnabled === true,
  );
  const immediate = derived(() => model.merge.mode === 'immediate');
  const scheduled = derived(() => model.merge.mode != null && !immediate.value);
  const pipelineStatus = derived(
    () => model.merge.options?.headPipeline?.status.toLowerCase() ?? '',
  );
  const pipelineWarning = derived(
    () =>
      immediate.value && ['failed', 'canceled'].includes(pipelineStatus.value),
  );
  const getModeIcon = () => (immediate.value ? CircleCheck : Clock);
  const labels = derived(() =>
    cancelling.value
      ? ({
          action: 'review.cancelAutoMerge',
          status: 'review.autoMergeEnabled',
        } as const)
      : model.merge.mode && modeLabels[model.merge.mode],
  );
  const statusLabel = derived(
    () => !pipelineWarning.value && !model.merge.error && labels.value?.status,
  );
  const pendingLabel = derived(() =>
    cancelling.value ? 'common.loading' : 'review.merging',
  );
  const count = derived(
    () =>
      model.merge.options?.commitCount ??
      model.metadata.metadata.data?.commitCount ??
      model.commits.count,
  );
  return (
    <Portal>
      <GlassDialog
        ref={model.merge.dialog}
        aria-labelledby={titleId}
        className="mr-merge-dialog"
        closeOnBackdrop={false}
        onClose={model.merge.onClosed}
        onCancel={(event) => {
          event.preventDefault();
          model.merge.close();
        }}
      >
        <div class="mr-merge-dialog__header">
          <div class="mr-merge-dialog__emblem">
            <CodeMerge className="size-5" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <h2 id={titleId}>
              {t('review.mergeDialogTitle', {
                iid: _props.mr.iid,
              })}
            </h2>
            <p
              class="wrap-anywhere line-clamp-2 text-fg-muted text-sm"
              title={_props.mr.title}
            >
              {_props.mr.title}
            </p>
          </div>
          <button
            aria-label={t('common.close')}
            type="button"
            class="mr-merge-dialog__close"
            disabled={model.merge.busy}
            onClick={model.merge.close}
          >
            <Xmark className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div class="mr-merge-dialog__body">
          <div class="mr-merge-dialog__summary">
            <div class="mr-merge-dialog__branches">
              <div class="mr-merge-dialog__branch">
                <span>{t('review.mergeSourceBranch')}</span>
                <code>{_props.mr.source_branch}</code>
              </div>
              <ArrowRight
                className="mr-merge-dialog__direction size-4"
                aria-hidden="true"
              />
              <div class="mr-merge-dialog__branch mr-merge-dialog__branch--target">
                <span>{t('review.mergeTargetBranch')}</span>
                <code>{_props.mr.target_branch}</code>
              </div>
            </div>
            <MrMergeCommitPreview
              model={model.commits}
              expanded={model.merge.commitsExpanded}
              count={count.value}
              disabled={model.merge.busy}
              onToggle={model.toggleMergeCommits}
              onOpenCommits={model.showMergeCommits}
            />
          </div>

          {model.merge.isLoading && (
            <StatusMessage className="mt-0">
              {t('review.checkingMerge')}
            </StatusMessage>
          )}
          {checks.value.length > 0 && (
            <MrMergeBlockers
              checks={checks.value}
              waiting={scheduled.value || cancelling.value}
            />
          )}
          {scheduled.value && (
            <StatusMessage className="mt-0">
              {t('review.mergeAfterGitLabChecks')}
            </StatusMessage>
          )}
          {pipelineWarning.value && (
            <div class="mr-merge-dialog__warning" role="status">
              <TriangleExclamation
                className="size-4 shrink-0"
                aria-hidden="true"
              />
              <p>{t('review.mergeFailedPipelineWarning')}</p>
            </div>
          )}
          {model.merge.unavailableReason && (
            <StatusMessage className="mt-0">
              {t(model.merge.unavailableReason)}
            </StatusMessage>
          )}
          {model.merge.options && model.merge.mode && (
            <MrMergeFields model={model.merge} options={model.merge.options} />
          )}
        </div>

        <div class="mr-merge-dialog__footer">
          {model.merge.error && !model.merge.isLoading && (
            <div class="mr-merge-dialog__error">
              <p role="alert">{model.merge.error}</p>
              <button
                type="button"
                class="glass-control mr-merge-dialog__button"
                disabled={model.merge.busy}
                onClick={model.merge.refresh}
              >
                {t(model.merge.options ? 'pipelines.refresh' : 'common.retry')}
              </button>
            </div>
          )}
          <div class="mr-merge-dialog__actions">
            {statusLabel.value && (
              <span class="mr-merge-dialog__state" data-ready={immediate.value}>
                <Dynamic
                  component={getModeIcon()}
                  className="size-4 shrink-0"
                  aria-hidden="true"
                />
                {t(statusLabel.value)}
              </span>
            )}
            <button
              type="button"
              class="glass-control mr-merge-dialog__button mr-merge-dialog__cancel"
              disabled={model.merge.busy}
              onClick={model.merge.close}
            >
              {t('common.cancel')}
            </button>
            {labels.value && (
              <button
                type="button"
                class={`${cancelling.value ? 'glass-control mr-merge-dialog__cancel-auto' : 'glass-primary'} mr-merge-dialog__button`}
                disabled={model.merge.busy}
                onClick={model.merge.confirm}
              >
                {!cancelling.value && (
                  <CodeMerge className="size-4 shrink-0" aria-hidden="true" />
                )}
                {t(model.merge.busy ? pendingLabel.value : labels.value.action)}
              </button>
            )}
          </div>
        </div>
      </GlassDialog>
    </Portal>
  );
};
