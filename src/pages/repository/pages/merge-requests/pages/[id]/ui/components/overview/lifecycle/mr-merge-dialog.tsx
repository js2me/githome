import {
  ArrowRight,
  CircleCheck,
  Clock,
  CodeMerge,
  TriangleExclamation,
  Xmark,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { type MessageKey, t } from '@/shared/lib/i18n';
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
} satisfies Record<MergeMode, { action: MessageKey; status: MessageKey }>;

export const MrMergeDialog = observer(
  ({
    model,
    mr,
  }: {
    model: MergeRequestDetailVM;
    mr: GitLabMergeRequestDC;
  }) => {
    const titleId = useId();
    const { merge } = model;
    const { options, mode, busy, isLoading, error, unavailableReason } = merge;
    const checks = mr.state === 'opened' ? merge.failedChecks : [];
    const cancelling = options?.autoMergeEnabled === true;
    const immediate = mode === 'immediate';
    const scheduled = mode != null && !immediate;
    const pipelineStatus = options?.headPipeline?.status.toLowerCase() ?? '';
    const pipelineWarning =
      immediate && ['failed', 'canceled'].includes(pipelineStatus);
    const ModeIcon = immediate ? CircleCheck : Clock;
    const labels = cancelling
      ? ({
          action: 'review.cancelAutoMerge',
          status: 'review.autoMergeEnabled',
        } as const)
      : mode && modeLabels[mode];
    const statusLabel = !pipelineWarning && !error && labels?.status;
    const pendingLabel = cancelling ? 'common.loading' : 'review.merging';
    const count =
      options?.commitCount ??
      model.metadata.metadata.data?.commitCount ??
      model.commits.count;

    return (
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
        <div className="mr-merge-dialog__header">
          <div className="mr-merge-dialog__emblem">
            <CodeMerge className="size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 id={titleId}>
              {t('review.mergeDialogTitle', { iid: mr.iid })}
            </h2>
            <p
              className="wrap-anywhere line-clamp-2 text-fg-muted text-sm"
              title={mr.title}
            >
              {mr.title}
            </p>
          </div>
          <button
            aria-label={t('common.close')}
            type="button"
            className="mr-merge-dialog__close"
            disabled={busy}
            onClick={merge.close}
          >
            <Xmark className="size-4" aria-hidden />
          </button>
        </div>

        <div className="mr-merge-dialog__body">
          <div className="mr-merge-dialog__summary">
            <div className="mr-merge-dialog__branches">
              <div className="mr-merge-dialog__branch">
                <span>{t('review.mergeSourceBranch')}</span>
                <code>{mr.source_branch}</code>
              </div>
              <ArrowRight
                className="mr-merge-dialog__direction size-4"
                aria-hidden
              />
              <div className="mr-merge-dialog__branch mr-merge-dialog__branch--target">
                <span>{t('review.mergeTargetBranch')}</span>
                <code>{mr.target_branch}</code>
              </div>
            </div>
            <MrMergeCommitPreview
              model={model.commits}
              expanded={merge.commitsExpanded}
              count={count}
              disabled={busy}
              onToggle={model.toggleMergeCommits}
              onOpenCommits={model.showMergeCommits}
            />
          </div>

          {isLoading && (
            <StatusMessage className="mt-0">
              {t('review.checkingMerge')}
            </StatusMessage>
          )}
          {checks.length > 0 && (
            <MrMergeBlockers
              checks={checks}
              waiting={scheduled || cancelling}
            />
          )}
          {scheduled && (
            <StatusMessage className="mt-0">
              {t('review.mergeAfterGitLabChecks')}
            </StatusMessage>
          )}
          {pipelineWarning && (
            <div className="mr-merge-dialog__warning" role="status">
              <TriangleExclamation className="size-4 shrink-0" aria-hidden />
              <p>{t('review.mergeFailedPipelineWarning')}</p>
            </div>
          )}
          {unavailableReason && (
            <StatusMessage className="mt-0">
              {t(unavailableReason)}
            </StatusMessage>
          )}
          {options && mode && <MrMergeFields model={merge} options={options} />}
        </div>

        <div className="mr-merge-dialog__footer">
          {error && !isLoading && (
            <div className="mr-merge-dialog__error">
              <p role="alert">{error}</p>
              <button
                type="button"
                className="glass-control mr-merge-dialog__button"
                disabled={busy}
                onClick={merge.refresh}
              >
                {t(options ? 'pipelines.refresh' : 'common.retry')}
              </button>
            </div>
          )}
          <div className="mr-merge-dialog__actions">
            {statusLabel && (
              <span className="mr-merge-dialog__state" data-ready={immediate}>
                <ModeIcon className="size-4 shrink-0" aria-hidden />
                {t(statusLabel)}
              </span>
            )}
            <button
              type="button"
              className="glass-control mr-merge-dialog__button mr-merge-dialog__cancel"
              disabled={busy}
              onClick={merge.close}
            >
              {t('common.cancel')}
            </button>
            {labels && (
              <button
                type="button"
                className={`${cancelling ? 'glass-control mr-merge-dialog__cancel-auto' : 'glass-primary'} mr-merge-dialog__button`}
                disabled={busy}
                onClick={merge.confirm}
              >
                {!cancelling && (
                  <CodeMerge className="size-4 shrink-0" aria-hidden />
                )}
                {t(busy ? pendingLabel : labels.action)}
              </button>
            )}
          </div>
        </div>
      </GlassDialog>
    );
  },
);
