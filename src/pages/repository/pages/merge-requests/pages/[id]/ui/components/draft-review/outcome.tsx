import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { DraftDialogVM } from '../../../model/draft-review/dialog';

export function ReviewDecisionField() {
  const model = useViewModel(DraftDialogVM);
  return (
    <Show
      when={
        model.decision ||
        model.canApprove ||
        model.canRequestChanges ||
        model.canComplete
      }
    >
      <label class="gh-field">
        {t('draftReview.outcome')}
        <select
          class="gh-input"
          value={model.decision?.kind ?? 'comment'}
          data-draft-outcome
          disabled={!model.canChange}
          onChange={(event) => model.chooseDecision(event.currentTarget.value)}
        >
          <option value="comment">{t('draftReview.onlyComments')}</option>
          {(model.canComplete || model.decision?.kind === 'reviewed') && (
            <option
              value="reviewed"
              disabled={!model.canComplete || model.withCommands}
            >
              {t('draftReview.reviewed')}
            </option>
          )}
          <option
            value="approve"
            disabled={!model.canApprove || model.withCommands}
          >
            {t('review.approve')}
          </option>
          <option
            value="requestChanges"
            disabled={!model.canRequestChanges || model.withCommands}
          >
            {t('review.requestChanges')}
          </option>
        </select>
        {model.decision?.kind === 'reviewed' && (
          <span class="gh-hint" data-review-consequence>
            {t('draftReview.clearRequested')}
          </span>
        )}
        {model.withCommands ? (
          <span class="gh-hint">{t('draftReview.separateCommands')}</span>
        ) : (
          model.decisionBlocked &&
          model.review.failure !== 'draftReview.revisionChanged' &&
          !model.review.saving && (
            <span role="alert" class="gh-error">
              {t('draftReview.revisionChanged')}
            </span>
          )
        )}
      </label>
    </Show>
  );
}
