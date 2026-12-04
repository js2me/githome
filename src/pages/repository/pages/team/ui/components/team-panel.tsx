import { PersonPlus } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { errorMessage, roleName } from '../../model/team';
import { filterLabel, filters, TeamPanelVM } from '../../model/team-panel';
import { MemberDialog } from './member-dialog';
import { TeamTable } from './team-table';

export const TeamPanel = withPropsViewModel(TeamPanelVM, ({ model, scope }) => {
  const {
    data,
    direct,
    loading,
    reload,
    filter,
    query,
    role,
    sort,
    dialogAction,
    message,
    access,
    visible,
    roles,
    error,
    upstreamLink,
  } = model;
  return (
    <section className="space-y-4" aria-label={t('team.title')}>
      <div className="flex flex-wrap gap-2">
        <div className="flex flex-wrap gap-2">
          {filters
            .filter((item) => item !== 'invitation' || access >= 40)
            .map((item) => (
              <button
                key={item}
                type="button"
                className={`${filter === item ? 'glass-primary' : 'glass-control'} rounded-lg px-3 py-2 text-sm`}
                aria-pressed={filter === item}
                onClick={() => model.setFilter(item)}
              >
                {t(filterLabel[item])}
              </button>
            ))}
        </div>
        {(upstreamLink || access >= 40) && (
          <div className="ms-auto flex max-w-full gap-2 text-sm">
            {upstreamLink && (
              <a
                href={upstreamLink}
                target="_blank"
                rel="noreferrer"
                className="glass-control inline-flex min-w-0 items-center justify-center rounded-lg px-3 py-2 text-center"
              >
                <span className="wrap-anywhere">{t('team.openInGitlab')}</span>
              </a>
            )}
            {access >= 40 && (
              <button
                type="button"
                disabled={loading || !data?.direct.data}
                className="glass-primary inline-flex min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-center font-medium"
                onClick={() => model.openDialog({ type: 'invite' })}
              >
                <PersonPlus className="size-4 shrink-0" aria-hidden />
                <span className="wrap-anywhere">{t('team.invite')}</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <input
          type="search"
          className="glass-input min-w-48 flex-1 rounded-lg px-3 py-2"
          aria-label={t('team.searchMembers')}
          placeholder={t('team.searchMembers')}
          value={query}
          onChange={(event) => model.setQuery(event.currentTarget.value)}
        />
        <select
          className="glass-input rounded-lg px-3 py-2"
          aria-label={t('team.role')}
          value={role}
          onChange={(event) => model.setRole(event.currentTarget.value)}
        >
          <option value="">{t('team.allRoles')}</option>
          {roles.map((level) => (
            <option key={level} value={level}>
              {roleName(level)}
            </option>
          ))}
        </select>
        <select
          className="glass-input rounded-lg px-3 py-2"
          aria-label={t('team.sort')}
          value={sort}
          onChange={(event) => model.setSort(event.currentTarget.value)}
        >
          <option value="name">{t('team.sortName')}</option>
          <option value="role">{t('team.sortRole')}</option>
        </select>
      </div>
      {message && <StatusMessage>{t(message)}</StatusMessage>}
      {error != null && !loading && (
        <StatusMessage error>
          {errorMessage(error)}
          <button
            type="button"
            className="glass-control ms-2 rounded-md px-2 py-1"
            onClick={reload}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {loading ? (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      ) : visible.length > 0 ? (
        <TeamTable
          scope={scope}
          entries={visible}
          access={access}
          onEdit={(entry) => model.openDialog({ type: 'edit', entry })}
          onRemove={(entry) => model.openDialog({ type: 'remove', entry })}
        />
      ) : (
        error == null && <StatusMessage>{t('team.empty')}</StatusMessage>
      )}
      {dialogAction && (
        <MemberDialog
          scope={scope}
          action={dialogAction}
          access={access}
          excluded={direct.map(({ id }) => id)}
          onClose={model.closeDialog}
          onSuccess={model.saved}
        />
      )}
    </section>
  );
});
