import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { PersonPlus } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { roleName } from '../../model/team';
import { filterLabel, TeamPanelVM } from '../../model/team-panel';

export function TeamControls() {
  const model = useViewModel(TeamPanelVM);
  const requests = () => model.filter === 'request';
  const searchLabel = () =>
    t(requests() ? 'team.searchRequests' : 'team.searchMembers');

  return (
    <div class="grid min-w-0 gap-3">
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <select
          class="gh-input team-filter-select"
          aria-label={t('team.title')}
          value={model.filter}
          onChange={(event) => {
            const value = event.currentTarget.value;
            const filter = model.filters.find((item) => item === value);
            if (filter) model.setFilter(filter);
          }}
        >
          <For each={model.filters}>
            {(item) => (
              <option value={item}>
                {t(filterLabel[item])}
                {item === 'request' &&
                  model.data?.requests?.data &&
                  ` (${model.data.requests.data.items.length})`}
              </option>
            )}
          </For>
        </select>
        <div class="team-filters flex min-w-0 flex-wrap gap-1">
          <For each={model.filters}>
            {(item) => (
              <button
                type="button"
                class="team-filter gh-btn gh-btn-quiet wrap-anywhere"
                aria-pressed={model.filter === item}
                data-team-filter={item}
                onClick={() => model.setFilter(item)}
              >
                {t(filterLabel[item])}
                {item === 'request' && model.data?.requests?.data && (
                  <span class="rounded-md bg-canvas-muted px-1.5 text-xs tabular-nums">
                    {model.data.requests.data.items.length}
                  </span>
                )}
              </button>
            )}
          </For>
        </div>
        {(model.upstreamLink || model.access >= 40) && (
          <div class="ms-auto flex max-w-full items-center gap-2">
            {model.upstreamLink && (
              <CopyButton
                className="gh-btn gh-btn-icon"
                iconOnly
                value={model.upstreamLink}
              />
            )}
            {model.access >= 40 && (
              <button
                type="button"
                disabled={model.loading || !model.data?.direct.data}
                class="team-invite gh-btn gh-btn-primary wrap-anywhere"
                aria-label={t('team.invite')}
                title={t('team.invite')}
                onClick={() => model.openDialog({ type: 'invite' })}
              >
                <PersonPlus aria-hidden="true" />
                <span>{t('team.invite')}</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div class="team-search" data-requests={requests()}>
        <input
          type="search"
          class="gh-input"
          aria-label={searchLabel()}
          placeholder={searchLabel()}
          value={model.query}
          onInput={(event) => model.setQuery(event.currentTarget.value)}
        />
        <Show
          when={!requests()}
          fallback={
            <button
              type="button"
              class="gh-btn"
              data-team-refresh
              disabled={model.loading}
              onClick={model.reload}
            >
              {t('issues.refresh')}
            </button>
          }
        >
          <select
            class="gh-input"
            aria-label={t('team.role')}
            value={model.role}
            onChange={(event) => model.setRole(event.currentTarget.value)}
          >
            <option value="">{t('team.allRoles')}</option>
            <For each={model.roles}>
              {(level) => <option value={level}>{roleName(level)}</option>}
            </For>
          </select>
          <select
            class="gh-input"
            aria-label={t('team.sort')}
            value={model.sort}
            onChange={(event) => model.setSort(event.currentTarget.value)}
          >
            <option value="name">{t('team.sortName')}</option>
            <option value="role">{t('team.sortRole')}</option>
          </select>
        </Show>
      </div>
    </div>
  );
}
