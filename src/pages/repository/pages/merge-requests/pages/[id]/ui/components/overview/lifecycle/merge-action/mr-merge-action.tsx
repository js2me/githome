import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createUniqueId, For, Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { CodeMerge, TriangleExclamation } from '@/shared/lib/solid/icons';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import {
  type MrMerge,
  mergingLabels,
} from '../../../../../model/merge/mr-merge';
import { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';
import { MrMergeDialog } from '../mr-merge-dialog';
import './mr-merge-action.css';

const toneHints: Partial<Record<MrMerge['actionTone'], MessageKey>> = {
  ready: 'review.mergeReady',
  blocked: 'review.mergeBlocked',
  waiting: 'review.checkingMerge',
  warning: 'review.mergeChecksNotPassed',
};
export const MrMergeAction = () => {
  const model = useViewModel(MergeRequestDetailVM);

  const merge = model.merge;
  const warningId = createUniqueId();
  return (
    <Show when={model.parentViewModel.mrInfo.mergeRequestDetail}>
      {(mr) => {
        const hint = createMemo(() => {
          if (
            !merge.isMerging &&
            !merge.scheduled &&
            model.parentViewModel.mrInfo.gitDiff.requiresLatestVersion
          )
            return t('review.latestVersionRequired');
          const checks = merge.failedChecks;
          if (!merge.isMerging && checks.length && mr().state === 'opened')
            return t('mergeChecks.blocked', { count: checks.length });
          const key = mergeHint(merge.actionTone, mr());
          return key && t(key);
        });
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
                data-merge-tone={merge.actionTone}
                aria-haspopup={merge.isMerging ? undefined : 'dialog'}
                aria-keyshortcuts={
                  merge.canOpenFromShortcut ? 'Control+M' : undefined
                }
                aria-busy={merge.isMerging || undefined}
                aria-label={
                  merge.isMerging ? t('review.mergingAction') : undefined
                }
                aria-describedby={hint() ? warningId : undefined}
                title={hint()}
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
                      <For each={mergingLabels}>
                        {(label) => (
                          <span data-current={label === merge.mergingLabel}>
                            {t(label)}
                          </span>
                        )}
                      </For>
                    </span>
                  </>
                ) : (
                  <>
                    {(merge.actionTone === 'warning' ||
                      merge.actionTone === 'blocked') && (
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
            {hint() && (
              <span id={warningId} class="sr-only">
                {hint()}
              </span>
            )}
            <MrMergeDialog mr={mr()} />
          </>
        );
      }}
    </Show>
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
