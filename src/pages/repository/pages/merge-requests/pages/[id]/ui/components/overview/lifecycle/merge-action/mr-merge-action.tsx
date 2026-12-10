import { CodeMerge, TriangleExclamation } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { cn } from '@/shared/lib/cn';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import {
  type MrMerge,
  mergingLabels,
} from '../../../../../model/merge/mr-merge';
import type { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';
import { MrMergeDialog } from '../mr-merge-dialog';
import './mr-merge-action.css';

const toneHints: Partial<Record<MrMerge['actionTone'], MessageKey>> = {
  ready: 'review.mergeReady',
  blocked: 'review.mergeBlocked',
  waiting: 'review.checkingMerge',
  warning: 'review.mergeChecksNotPassed',
};

export const MrMergeAction = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const merge = model.merge;
    const mr = model.parentViewModel.mrInfo.mergeRequestDetail;
    const warningId = useId();
    const { isMerging } = merge;
    if (!mr) return null;

    const checks = merge.failedChecks;
    const blocked = !isMerging && checks.length > 0 && mr.state === 'opened';
    const tone = merge.actionTone;
    const hintKey =
      tone === 'warning' && (mr.draft || mr.work_in_progress)
        ? 'review.draft'
        : tone === 'warning' &&
            (mr.head_pipeline?.status === 'failed' ||
              mr.head_pipeline?.status === 'canceled')
          ? 'review.mergeFailedPipelineWarning'
          : toneHints[tone];
    const hint = blocked
      ? t('mergeChecks.blocked', { count: checks.length })
      : hintKey && t(hintKey);

    return (
      <>
        <span className="isolate inline-flex">
          <button
            type="button"
            className={cn(
              actionClass,
              isMerging && 'mr-merge-action--pending',
              'mr-merge-action',
            )}
            data-merge-tone={tone}
            aria-haspopup={isMerging ? undefined : 'dialog'}
            aria-keyshortcuts={
              merge.canOpenFromShortcut ? 'Control+M' : undefined
            }
            aria-busy={isMerging || undefined}
            aria-label={isMerging ? t('review.mergingAction') : undefined}
            aria-describedby={hint ? warningId : undefined}
            title={hint}
            disabled={!merge.canOpen}
            onPointerEnter={merge.preload}
            onFocus={merge.preload}
            onClick={merge.open}
          >
            {isMerging ? (
              <>
                <CodeMerge
                  className="mr-merge-action__icon size-4 shrink-0"
                  aria-hidden
                />
                <span className="mr-merge-action__labels" aria-hidden>
                  {mergingLabels.map((label) => (
                    <span
                      key={label}
                      data-current={label === merge.mergingLabel}
                    >
                      {t(label)}
                    </span>
                  ))}
                </span>
              </>
            ) : (
              <>
                {(tone === 'warning' || tone === 'blocked') && (
                  <TriangleExclamation
                    className="size-4 shrink-0 text-[var(--merge-accent)]"
                    aria-hidden
                  />
                )}
                {t(
                  merge.scheduled
                    ? 'review.autoMergeEnabled'
                    : 'review.mergeAction',
                )}
              </>
            )}
          </button>
        </span>
        <span className="sr-only" role="status">
          {isMerging && t('review.mergingAction')}
        </span>
        {hint && (
          <span id={warningId} className="sr-only">
            {hint}
          </span>
        )}
        <MrMergeDialog model={model} mr={mr} />
      </>
    );
  },
);
