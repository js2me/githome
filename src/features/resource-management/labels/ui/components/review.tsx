import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { preview } from '../../model/draft';
import { LabelsVM } from '../../model/vm';

export function LabelReview() {
  const model = useViewModel(LabelsVM);
  return (
    <Show when={model.review} keyed>
      {(review) => (
        <>
          <span class="label-chip" style={preview(review.item.color)}>
            <bdi>{review.item.name}</bdi>
          </span>
          <p>
            {review.type === 'delete'
              ? t('resourceLabels.removeHint')
              : t('resourceLabels.promoteHint', {
                  path: model.report?.access.parent?.fullPath ?? '',
                })}
          </p>
          <label class="gh-field">
            {t('management.confirm', { path: review.item.name })}
            <input
              class="gh-input"
              required
              name="confirm-label"
              autocomplete="off"
              autocapitalize="off"
              value={model.confirmation}
              onInput={(e) => model.setConfirmation(e.currentTarget.value)}
            />
          </label>
        </>
      )}
    </Show>
  );
}
