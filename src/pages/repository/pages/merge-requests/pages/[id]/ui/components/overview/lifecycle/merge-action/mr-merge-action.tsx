import { createUniqueId, Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { CodeMerge, TriangleExclamation } from '@/shared/lib/solid/icons';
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
export const MrMergeAction = ({ model }: { model: MergeRequestDetailVM }) => {
  const merge = model.merge;
  const warningId = createUniqueId();
  return (
    <>
      {(() => {
        const mr = model.parentViewModel.mrInfo.mergeRequestDetail;
        if (!mr) return null;
        const checks = merge.failedChecks;
        const blocked =
          !merge.isMerging && checks.length > 0 && mr.state === 'opened';
        const tone = merge.actionTone;
        const hintKey = mergeHint(tone, mr);
        const hint = blocked
          ? t('mergeChecks.blocked', {
              count: checks.length,
            })
          : hintKey && t(hintKey);
        return (
          <>
            <span class="isolate inline-flex">
              <button
                type="button"
                class={cn(
                  actionClass,
                  merge.isMerging && 'mr-merge-action--pending',
                  'mr-merge-action',
                )}
                data-merge-tone={tone}
                aria-haspopup={merge.isMerging ? undefined : 'dialog'}
                aria-keyshortcuts={
                  merge.canOpenFromShortcut ? 'Control+M' : undefined
                }
                aria-busy={merge.isMerging || undefined}
                aria-label={
                  merge.isMerging ? t('review.mergingAction') : undefined
                }
                aria-describedby={hint ? warningId : undefined}
                title={hint}
                disabled={!merge.canOpen}
                onPointerEnter={merge.preload}
                onFocus={merge.preload}
                onClick={merge.open}
              >
                {merge.isMerging ? (
                  <>
                    <CodeMerge
                      className="mr-merge-action__icon size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span class="mr-merge-action__labels" aria-hidden="true">
                      {mergingLabels.map((label) => (
                        <span data-current={label === merge.mergingLabel}>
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
                        aria-hidden="true"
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
            <span class="sr-only" role="status">
              {merge.isMerging && t('review.mergingAction')}
            </span>
            {hint && (
              <span id={warningId} class="sr-only">
                {hint}
              </span>
            )}
          </>
        );
      })()}
      <Show when={model.parentViewModel.mrInfo.mergeRequestDetail}>
        {(value) => <MrMergeDialog model={model} mr={value()} />}
      </Show>
    </>
  );
};

function mergeHint(
  tone: MrMerge['actionTone'],
  mr: NonNullable<
    MergeRequestDetailVM['parentViewModel']['mrInfo']['mergeRequestDetail']
  >,
) {
  return tone === 'warning' && (mr.draft || mr.work_in_progress)
    ? 'review.draft'
    : tone === 'warning' &&
        (mr.head_pipeline?.status === 'failed' ||
          mr.head_pipeline?.status === 'canceled')
      ? 'review.mergeFailedPipelineWarning'
      : toneHints[tone];
}
