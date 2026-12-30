import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { schedule } from '../../model/list';
import { MilestonesVM } from '../../model/vm';

export function MilestoneReview() {
  const model = useViewModel(MilestonesVM);
  return (
    <Show when={model.review} keyed>
      {(review) => (
        <>
          <div>
            <strong>
              <bdi>{review.item.title}</bdi>
            </strong>
            <p class="gh-hint mt-1">{schedule(review.item)}</p>
          </div>
          <p>
            {review.type === 'promote'
              ? t('milestones.promoteHint', {
                  path: model.report?.access.parent?.fullPath ?? '',
                })
              : t(
                  review.type === 'delete'
                    ? 'milestones.removeHint'
                    : `milestones.${review.type}Hint`,
                )}
          </p>
          <Show when={model.destructive}>
            <label class="gh-field">
              {t('management.confirm', { path: review.item.title })}
              <input
                required
                name="confirm-milestone"
                class="gh-input"
                autocomplete="off"
                autocapitalize="off"
                value={model.confirmation}
                onInput={(event) =>
                  model.setConfirmation(event.currentTarget.value)
                }
              />
            </label>
          </Show>
        </>
      )}
    </Show>
  );
}
