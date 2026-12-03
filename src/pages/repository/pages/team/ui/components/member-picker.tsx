import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { MemberPickerVM } from '../../model/member-picker';
import { errorMessage } from '../../model/team';

export const MemberPicker = withPropsViewModel(
  MemberPickerVM,
  ({ model, connection, disabled }) => {
    const { mode, search, selected, error, term, matches: users } = model;
    return (
      <fieldset disabled={disabled} className="grid gap-2">
        <legend className="mb-2 font-medium">
          {t('team.inviteToProject')}
        </legend>
        <div className="mb-1 flex flex-wrap gap-x-4 gap-y-2">
          {(['user', 'email'] as const).map((option) => (
            <label key={option} className="flex items-center gap-1.5">
              <input
                type="radio"
                name="team-invite-mode"
                checked={mode === option}
                onChange={() => model.setMode(option)}
              />
              {t(option === 'user' ? 'team.gitlabAccount' : 'team.email')}
            </label>
          ))}
        </div>
        {mode === 'email' ? (
          <label className="grid gap-1.5">
            {t('team.email')}
            <input
              className="glass-input rounded-lg px-3 py-2"
              type="email"
              required
              value={search}
              onChange={({ currentTarget }) =>
                model.setEmail(
                  currentTarget.value,
                  currentTarget.validity.valid,
                )
              }
            />
          </label>
        ) : selected ? (
          <div className="glass-panel flex items-center justify-between gap-2 rounded-lg p-2">
            <span>
              {selected.name} (@{selected.username})
            </span>
            <button
              type="button"
              className="glass-control rounded-md px-2 py-1"
              onClick={model.clear}
            >
              {t('team.changeAccount')}
            </button>
          </div>
        ) : (
          <>
            <label className="grid gap-1.5">
              {t('team.searchUsers')}
              <input
                className="glass-input rounded-lg px-3 py-2"
                type="search"
                value={search}
                onChange={(event) => model.setSearch(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault();
                }}
              />
            </label>
            {term.length >= 2 &&
              (error != null ? (
                <p role="alert" className="text-red-600 dark:text-red-400">
                  {errorMessage(error)}
                </p>
              ) : users?.length ? (
                <ul className="glass-panel max-h-44 overflow-y-auto rounded-lg">
                  {users.map((user) => (
                    <li key={user.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[var(--glass-hover)]"
                        onClick={() => model.select(user)}
                      >
                        <GitlabAvatar
                          connection={connection}
                          avatarUrl={user.avatar_url}
                          name={user.name}
                          className="size-7 shrink-0 rounded-full object-cover"
                        />
                        <span>
                          {user.name}{' '}
                          <span className="text-fg-muted">
                            @{user.username}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p role="status" className="text-fg-muted">
                  {t(users ? 'team.noUsers' : 'common.loading')}
                </p>
              ))}
          </>
        )}
      </fieldset>
    );
  },
);
