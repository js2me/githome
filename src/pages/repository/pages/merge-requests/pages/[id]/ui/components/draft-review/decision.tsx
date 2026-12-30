import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { DraftDialogVM } from '../../../model/draft-review/dialog';

export function ReviewDecisionPreview() {
  const model = useViewModel(DraftDialogVM);
  return (
    <>
      {model.decision && (
        <div class="mb-3 grid gap-1 rounded-lg bg-canvas-subtle p-3">
          <strong>
            {t(
              model.decision.kind === 'approve'
                ? 'review.approve'
                : 'review.requestChanges',
            )}{' '}
            · <code>{model.decision.head.slice(0, 8)}</code>
          </strong>
          <p>{t('draftReview.sequence')}</p>
          {model.decision.wasApproved && (
            <p class="font-medium">{t('draftReview.replaceApproval')}</p>
          )}
          {model.decision.resolvesThreads && (
            <p>{t('draftReview.autoResolve')}</p>
          )}
          {model.decision.kind === 'requestChanges' && (
            <p>{t('draftReview.becomeReviewer')}</p>
          )}
          {model.decisionBlocked && (
            <p class="gh-error" role="alert">
              {t('draftReview.revisionChanged')}
            </p>
          )}
        </div>
      )}
    </>
  );
}
