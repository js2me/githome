import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { badgeName, hosts } from '../../model/list';
import { BadgesVM } from '../../model/vm';
export function BadgeReview() {
  const model = useViewModel(BadgesVM);
  return (
    <Show when={model.review} keyed>
      {({ item }) => (
        <>
          <div>
            <strong>
              <bdi>{badgeName(item)}</bdi>
            </strong>
            <p class="gh-hint mt-1">{hosts(item).join(' · ')}</p>
          </div>
          <p>
            {t(
              model.scope.kind === 'projects'
                ? 'badges.removeHint'
                : 'badges.groupRemoveHint',
            )}
          </p>
          <label class="gh-field">
            {t('management.confirm', { path: item.name || `#${item.id}` })}
            <input
              required
              name="confirm-badge"
              class="gh-input"
              autocomplete="off"
              autocapitalize="off"
              value={model.confirmation}
              onInput={(event) =>
                model.setConfirmation(event.currentTarget.value)
              }
            />
          </label>
        </>
      )}
    </Show>
  );
}
