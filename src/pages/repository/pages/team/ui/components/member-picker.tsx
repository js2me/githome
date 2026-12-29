import { withPropsViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { MemberPickerVM } from '../../model/member-picker';
import { errorMessage } from '../../model/team';

const inviteModes = ['user', 'email'] as const;

export const MemberPicker = withPropsViewModel(MemberPickerVM, (props) => {
  const model = props.model;
  return (
    <fieldset disabled={props.disabled} class="grid gap-2">
      <legend class="mb-2 font-medium">
        {t(props.group ? 'management.inviteGroup' : 'team.inviteToProject')}
      </legend>
      <div class="mb-1 flex flex-wrap gap-x-4 gap-y-2">
        <For each={inviteModes}>
          {(option) => (
            <label class="flex items-center gap-1.5">
              <input
                type="radio"
                name="team-invite-mode"
                checked={model.mode === option}
                onChange={() => model.setMode(option)}
              />
              {t(option === 'user' ? 'team.gitlabAccount' : 'team.email')}
            </label>
          )}
        </For>
      </div>
      {model.mode === 'email' ? (
        <label class="grid gap-1.5">
          {t('team.email')}
          <input
            class="glass-input rounded-lg px-3 py-2"
            type="email"
            required
            value={model.search}
            onInput={({ currentTarget }) =>
              model.setEmail(currentTarget.value, currentTarget.validity.valid)
            }
          />
        </label>
      ) : model.selected ? (
        <div class="glass-panel flex items-center justify-between gap-2 rounded-lg p-2">
          <span>
            {model.selected.name} (@{model.selected.username})
          </span>
          <button
            type="button"
            class="glass-control rounded-md px-2 py-1"
            onClick={model.clear}
          >
            {t('team.changeAccount')}
          </button>
        </div>
      ) : (
        <>
          <label class="grid gap-1.5">
            {t('team.searchUsers')}
            <input
              class="glass-input rounded-lg px-3 py-2"
              type="search"
              value={model.search}
              onInput={(event) => model.setSearch(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault();
              }}
            />
          </label>
          {model.term.length >= 2 &&
            (model.error != null ? (
              <p role="alert" class="text-red-600 dark:text-red-400">
                {errorMessage(model.error)}
              </p>
            ) : model.matches?.length ? (
              <ul class="glass-panel max-h-44 overflow-y-auto rounded-lg">
                {model.matches.map((user) => (
                  <li>
                    <button
                      type="button"
                      class="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[var(--glass-hover)]"
                      onClick={() => model.select(user)}
                    >
                      <GitlabAvatar
                        connection={props.connection}
                        avatarUrl={user.avatar_url}
                        name={user.name}
                        className="size-7 shrink-0 rounded-full object-cover"
                      />
                      <span>
                        {user.name}{' '}
                        <span class="text-fg-muted">@{user.username}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status" class="text-fg-muted">
                {t(model.matches ? 'team.noUsers' : 'common.loading')}
              </p>
            ))}
        </>
      )}
    </fieldset>
  );
});
