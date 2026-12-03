import { TriangleExclamation } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrMergeDialog } from './mr-merge-dialog';

export const MrMergeAction = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const merge = model.merge;
    const mr = model.parentViewModel.mrInfo.mergeRequestDetail;
    const warningId = useId();
    if (!mr) return null;

    const checks = merge.failedChecks;
    const blocked = checks.length > 0 && mr.state === 'opened';

    return (
      <>
        <button
          type="button"
          className={actionClass}
          aria-haspopup="dialog"
          aria-describedby={blocked ? warningId : undefined}
          title={
            blocked
              ? t('mergeChecks.blocked', { count: checks.length })
              : undefined
          }
          disabled={!merge.canOpen}
          onClick={merge.open}
        >
          {blocked && (
            <TriangleExclamation
              className="size-4 shrink-0 text-orange-500"
              aria-hidden
            />
          )}
          {t(
            merge.scheduled ? 'review.autoMergeEnabled' : 'review.mergeAction',
          )}
        </button>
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
