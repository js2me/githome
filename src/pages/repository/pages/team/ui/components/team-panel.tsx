import { withPropsViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { PersonPlus } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { errorMessage, roleName } from '../../model/team';
import { filterLabel, filters, TeamPanelVM } from '../../model/team-panel';
import { MemberDialog } from './member-dialog';
import { TeamTable } from './team-table';
export const TeamPanel = withPropsViewModel(TeamPanelVM, (props) => {
  const model = props.model;
  return (
    <section class="space-y-4" aria-label={t('team.title')}>
      <div class="flex flex-wrap gap-2">
        <div class="flex flex-wrap gap-2">
          <For
            each={filters.filter(
              (item) => item !== 'invitation' || model.access >= 40,
            )}
          >
            {(item) => (
              <button
                type="button"
                class={`${model.filter === item ? 'glass-primary' : 'glass-control'} rounded-lg px-3 py-2 text-sm`}
                aria-pressed={model.filter === item}
                onClick={() => model.setFilter(item)}
              >
                {t(filterLabel[item])}
              </button>
            )}
          </For>
        </div>
        {(model.upstreamLink || model.access >= 40) && (
          <div class="ms-auto flex max-w-full gap-2 text-sm">
            {model.upstreamLink && (
              <CopyButton
                className="glass-control inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-center"
                value={model.upstreamLink}
              />
            )}
            {model.access >= 40 && (
              <button
                type="button"
                disabled={model.loading || !model.data?.direct.data}
                class="glass-primary inline-flex min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-center font-medium"
                onClick={() =>
                  model.openDialog({
                    type: 'invite',
                  })
                }
              >
                <PersonPlus className="size-4 shrink-0" aria-hidden="true" />
                <span class="wrap-anywhere">{t('team.invite')}</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div class="flex flex-wrap gap-2 text-sm">
        <input
          type="search"
          class="glass-input min-w-48 flex-1 rounded-lg px-3 py-2"
          aria-label={t('team.searchMembers')}
          placeholder={t('team.searchMembers')}
          value={model.query}
          onInput={(event) => model.setQuery(event.currentTarget.value)}
        />
        <select
          class="glass-input rounded-lg px-3 py-2"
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
          class="glass-input rounded-lg px-3 py-2"
          aria-label={t('team.sort')}
          value={model.sort}
          onChange={(event) => model.setSort(event.currentTarget.value)}
        >
          <option value="name">{t('team.sortName')}</option>
          <option value="role">{t('team.sortRole')}</option>
        </select>
      </div>
      {model.message && <StatusMessage>{t(model.message)}</StatusMessage>}
      {model.error != null && !model.loading && (
        <StatusMessage error>
          {errorMessage(model.error)}
          <button
            type="button"
            class="glass-control ms-2 rounded-md px-2 py-1"
            onClick={model.reload}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {model.loading ? (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      ) : model.visible.length > 0 ? (
        <TeamTable
          scope={props.scope}
          entries={model.visible}
          access={model.access}
          onEdit={(entry) =>
            model.openDialog({
              type: 'edit',
              entry,
            })
          }
          onRemove={(entry) =>
            model.openDialog({
              type: 'remove',
              entry,
            })
          }
        />
      ) : (
        model.error == null && <StatusMessage>{t('team.empty')}</StatusMessage>
      )}
      {model.dialogAction && (
        <MemberDialog
          scope={props.scope}
          action={model.dialogAction}
          access={model.access}
          excluded={model.direct.map(({ id }) => id)}
          onClose={model.closeDialog}
          onSuccess={model.saved}
        />
      )}
    </section>
  );
});
