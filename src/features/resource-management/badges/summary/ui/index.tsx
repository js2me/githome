import { withPropsViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Picture } from '@/shared/lib/solid/icons';
import { badgeName } from '../../model/list';
import { ResourceBadges } from '../../ui';
import { BadgeSummaryVM } from '../model/vm';

export const BadgeSummary = withPropsViewModel(BadgeSummaryVM, (props) => {
  const { model } = props;
  const [selected, setSelected] = createSignal<number>();
  const close = () => setSelected(undefined);
  return (
    <>
      <Show when={model.badges.data?.length}>
        <div
          class="mt-2 flex min-w-0 flex-wrap items-center gap-1"
          data-badge-summary
          aria-label={t('badges.title')}
        >
          <For each={model.badges.data?.slice(0, 3)}>
            {(badge) => (
              <button
                type="button"
                class="gh-btn gh-btn-sm max-w-full"
                title={badgeName(badge)}
                aria-haspopup="dialog"
                data-badge-summary-id={badge.id}
                onClick={() => setSelected(badge.id)}
              >
                <Picture aria-hidden="true" />
                <span class="max-w-40 truncate">{badgeName(badge)}</span>
              </button>
            )}
          </For>
          {(model.badges.data?.length ?? 0) > 3 && (
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              aria-haspopup="dialog"
              onClick={() => setSelected(0)}
            >
              {t('resourceLabels.clear')}
            </button>
          )}
        </div>
      </Show>
      <Show
        when={
          selected() !== undefined &&
          model.globals.stores.settings.activeConnection
        }
        keyed
      >
        {(connection) => (
          <ResourceBadges
            kind={props.kind}
            id={props.id}
            fullPath={props.fullPath}
            connection={connection}
            focusId={selected() || undefined}
            onClose={close}
            navigate={(action) => {
              close();
              action();
            }}
          />
        )}
      </Show>
    </>
  );
});
