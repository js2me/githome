import { useViewModel } from 'mobx-view-model-solid';
import { ConnectionButton } from '@/features/workspace-navigation/ui/components/accounts/connection-button';
import type { ForgeProvider } from '@/shared/api/forge/contracts';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Plus } from '@/shared/lib/solid/icons';
import { LayoutVM } from '../../../model/vm';
import { BitbucketConnectionFields } from './bitbucket-connection-fields';
export const AccountsSettings = () => {
  const model = useViewModel(LayoutVM);

  const settings = model.globals.stores.settings;
  return (
    <section id="settings-accounts" aria-labelledby="settings-accounts-title">
      <h3 id="settings-accounts-title" class="mb-4 font-semibold text-lg">
        {t('settings.accounts')}
      </h3>
      {settings.connectionOptions.length > 0 && (
        <div class="mb-5 flex max-h-44 flex-col gap-1 overflow-y-auto border-[var(--glass-border)] border-b pb-4">
          {settings.connectionOptions.map(({ id, label }) => (
            <ConnectionButton
              placement="list"
              session={
                settings.activeSession?.id === id
                  ? settings.activeSession
                  : null
              }
              fallbackLabel={label}
              selected={model.draftConnectionId === id}
              onClick={() => model.selectConnection(id)}
            />
          ))}
          <button
            type="button"
            aria-pressed={!model.draftConnectionId}
            class="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 font-semibold text-[var(--glass-accent)] text-sm hover:bg-[var(--glass-hover)] aria-pressed:bg-[var(--glass-selected)]"
            onClick={model.selectNewConnection}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('connection.newConnection')}
          </button>
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          model.saveConnection();
        }}
      >
        <label class="mb-4 grid gap-1.5 font-semibold text-sm">
          {t('forge.provider')}
          <select
            class="glass-input min-w-0 rounded-xl px-3.5 py-2.5 font-normal"
            value={model.draftProvider}
            disabled={Boolean(model.draftConnectionId)}
            onChange={(event) =>
              model.setDraftProvider(event.target.value as ForgeProvider)
            }
          >
            <option value="gitlab">GitLab</option>
            <option value="github">GitHub</option>
            <option value="bitbucket">Bitbucket Cloud</option>
          </select>
        </label>
        {model.draftProvider === 'bitbucket' && <BitbucketConnectionFields />}
        {model.draftProvider === 'gitlab' && (
          <label class="mb-4 grid gap-1.5 font-semibold text-sm">
            {t('connection.gitlabAddress')}
            <input
              ref={(element) =>
                bindElement(element, () => model.connectionUrlInput)
              }
              class="glass-input min-w-0 rounded-xl px-3.5 py-2.5 font-normal"
              type="text"
              inputMode="url"
              autocomplete="off"
              autoCapitalize="none"
              spellcheck={false}
              placeholder="https://gitlab.com"
              value={model.draftGitlabUrl}
              onInput={(event) => model.setDraftGitlabUrl(event.target.value)}
            />
          </label>
        )}
        <label class="grid gap-1.5 font-semibold text-sm">
          {model.draftProvider === 'bitbucket'
            ? t('forge.apiToken')
            : t('connection.accessToken')}
          <input
            class="glass-input min-w-0 rounded-xl px-3.5 py-2.5 font-normal"
            type="password"
            autocomplete="off"
            placeholder={
              model.draftProvider === 'gitlab' ? 'glpat-…' : undefined
            }
            value={model.draftGitToken}
            onInput={(event) => model.setDraftGitToken(event.target.value)}
          />
        </label>
        {model.draftProvider === 'gitlab' && (
          <>
            <label class="mt-4 grid gap-1.5 font-semibold text-sm">
              <span>
                {t('connection.jiraAddress')}{' '}
                <span class="font-normal text-fg-muted">
                  {t('connection.optional')}
                </span>
              </span>
              <input
                class="glass-input min-w-0 rounded-xl px-3.5 py-2.5 font-normal"
                type="url"
                autocomplete="off"
                autoCapitalize="none"
                spellcheck={false}
                placeholder="https://company.atlassian.net"
                value={model.draftJiraUrl}
                aria-invalid={model.isDraftJiraUrlInvalid || undefined}
                aria-describedby="connection-jira-hint"
                onInput={(event) => model.setDraftJiraUrl(event.target.value)}
              />
            </label>
            <p id="connection-jira-hint" class="mt-1.5 text-fg-muted text-xs">
              {model.isDraftJiraUrlInvalid
                ? t('connection.enterAFullHttpOrHttpsAddress')
                : t('connection.usedForIssueAndProjectLinksWhen')}
            </p>
          </>
        )}
        <div class="mt-5 flex flex-wrap items-center justify-end gap-2">
          {model.draftConnectionId && (
            <button
              class="glass-control mr-auto rounded-xl px-3 py-2 text-red-700 text-sm dark:text-red-300"
              type="button"
              onClick={model.removeConnection}
            >
              {t('review.delete')}
            </button>
          )}
          <button
            class="glass-primary rounded-xl px-4 py-2 font-semibold text-sm"
            type="submit"
            disabled={!model.canSubmitConnection}
          >
            {model.draftConnectionId
              ? t('common.save')
              : t('connection.connect')}
          </button>
        </div>
      </form>
    </section>
  );
};
