import { CodeMerge, TriangleExclamation } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import { mergingLabels } from '../../../../../model/merge/mr-merge';
import type { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';
import { MrMergeDialog } from '../mr-merge-dialog';
import './mr-merge-action.css';

export const MrMergeAction = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const merge = model.merge;
    const mr = model.parentViewModel.mrInfo.mergeRequestDetail;
    const warningId = useId();
    const { isMerging } = merge;
    if (!mr) return null;

    const checks = merge.failedChecks;
    const blocked = !isMerging && checks.length > 0 && mr.state === 'opened';

    return (
      <>
        <span className="isolate inline-flex">
          <button
            type="button"
            className={cn(actionClass, isMerging && 'mr-merge-action--pending')}
            aria-haspopup={isMerging ? undefined : 'dialog'}
            aria-busy={isMerging || undefined}
            aria-label={isMerging ? t('review.mergingAction') : undefined}
            aria-describedby={blocked ? warningId : undefined}
            title={
              blocked
                ? t('mergeChecks.blocked', { count: checks.length })
                : undefined
            }
            disabled={!merge.canOpen}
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
                {blocked && (
                  <TriangleExclamation
                    className="size-4 shrink-0 text-orange-500"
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
        {blocked && (
          <span id={warningId} className="sr-only">
            {t('mergeChecks.blocked', { count: checks.length })}
          </span>
        )}
        <MrMergeDialog model={model} mr={mr} />
      </>
    );
  },
);
