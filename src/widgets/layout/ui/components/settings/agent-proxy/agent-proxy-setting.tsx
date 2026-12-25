import type { AgentProxyMode } from '@/shared/lib/agent-proxy/types';
import { type MessageKey, t } from '@/shared/lib/i18n';
import type { AgentProxySettings } from '../../../../model/integrations/agent-proxy-settings';

const modes: Record<AgentProxyMode, MessageKey> = {
  read: 'settings.agentProxyRead',
  write: 'settings.agentProxyWrite',
};
const actionClass =
  'glass-control shrink-0 cursor-pointer rounded-lg px-3 py-1.5 font-semibold text-xs disabled:cursor-not-allowed disabled:opacity-60';
const valueClass =
  'glass-input min-w-0 w-full rounded-lg px-2 py-1.5 font-mono text-xs';
export const AgentProxySetting = ({ model }: { model: AgentProxySettings }) => {
  return (
    <section class="mt-6" aria-labelledby="settings-agent-proxy">
      <h3 id="settings-agent-proxy" class="font-semibold text-lg">
        {t('settings.agentProxy')}
      </h3>
      <p class="mt-1 mb-4 text-fg-muted text-sm">
        {t('settings.agentProxyDescription')}
      </p>

      <div class="glass-panel divide-y divide-border-default rounded-xl">
        <div class="grid gap-2 p-4">
          <p class="text-sm">
            {model.activeLabel
              ? t('settings.agentProxyActive', {
                  connection: model.activeLabel,
                })
              : t('settings.agentProxyNoConnection')}
          </p>
          <div class="flex flex-wrap items-end gap-2">
            <label class="grid gap-1 font-semibold text-xs">
              {t('settings.agentProxyMode')}
              <select
                class="glass-input rounded-lg px-2 py-1.5 text-sm"
                value={model.mode}
                disabled={
                  !model.activeLabel || model.busy || Boolean(model.credential)
                }
                onChange={(event) =>
                  model.setMode(
                    event.target.value === 'write' ? 'write' : 'read',
                  )
                }
              >
                <option value="read">{t(modes.read)}</option>
                <option value="write">{t(modes.write)}</option>
              </select>
            </label>
            <button
              class="glass-primary cursor-pointer rounded-lg px-3 py-1.5 font-semibold text-sm disabled:cursor-not-allowed disabled:opacity-60"
              type="button"
              disabled={
                !model.activeLabel || model.busy || Boolean(model.credential)
              }
              onClick={model.create}
            >
              {t('settings.agentProxyCreate')}
            </button>
          </div>
          {model.mode === 'write' && (
            <p class="text-fg-muted text-xs">
              {t('settings.agentProxyWriteDescription')}
            </p>
          )}
        </div>

        {model.credential && (
          <div class="grid gap-3 p-4">
            <p class="text-fg-muted text-sm" role="status">
              {t('settings.agentProxyTokenOnce')}
            </p>
            <div class="flex items-end gap-2">
              <label class="grid min-w-0 flex-1 gap-1 font-semibold text-xs">
                {t('settings.agentProxyUrl')}
                <input
                  class={valueClass}
                  type="text"
                  autocomplete="off"
                  spellcheck={false}
                  readOnly
                  value={model.credential.grant.baseUrl}
                />
              </label>
              <button
                type="button"
                class={actionClass}
                onClick={() =>
                  void model.copy('url', model.credential!.grant.baseUrl)
                }
              >
                {t(
                  model.clipboard === 'url'
                    ? 'settings.agentProxyCopied'
                    : 'settings.agentProxyCopyUrl',
                )}
              </button>
            </div>
            <div class="flex items-end gap-2">
              <label class="grid min-w-0 flex-1 gap-1 font-semibold text-xs">
                {t('settings.agentProxyToken')}
                <input
                  class={valueClass}
                  type="text"
                  autocomplete="off"
                  spellcheck={false}
                  readOnly
                  value={model.credential.token}
                />
              </label>
              <button
                type="button"
                class={actionClass}
                onClick={() =>
                  void model.copy('token', model.credential!.token)
                }
              >
                {t(
                  model.clipboard === 'token'
                    ? 'settings.agentProxyCopied'
                    : 'settings.agentProxyCopyToken',
                )}
              </button>
            </div>
            <button
              type="button"
              class={`${actionClass} justify-self-end`}
              onClick={model.dismissCredential}
            >
              {t('settings.agentProxyHideToken')}
            </button>
          </div>
        )}

        <div class="grid gap-2 p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="font-semibold text-sm">
              {t('settings.agentProxyGrants')}
            </h4>
            <button
              type="button"
              class={actionClass}
              disabled={model.busy}
              onClick={model.load}
            >
              {t('settings.agentProxyRefresh')}
            </button>
          </div>
          {model.grants.length > 0 ? (
            <ul class="grid gap-2">
              {model.grants.map((grant) => (
                <li class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <span class="font-semibold">{model.labelFor(grant)}</span>
                      <span class="text-fg-muted text-xs">
                        {t(modes[grant.mode])}
                      </span>
                    </p>
                    <code class="break-all font-mono text-fg-muted text-xs">
                      {grant.baseUrl}
                    </code>
                  </div>
                  <button
                    type="button"
                    class={actionClass}
                    disabled={model.busy}
                    onClick={() => void model.revoke(grant.id)}
                  >
                    {t('settings.agentProxyRevoke')}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p class="text-fg-muted text-sm" role="status">
              {t(
                model.busy
                  ? 'settings.agentProxyLoading'
                  : 'settings.agentProxyEmpty',
              )}
            </p>
          )}
          {(model.failed || model.clipboard === 'failed') && (
            <p class="text-red-700 text-sm dark:text-red-300" role="alert">
              {t(
                model.failed
                  ? 'settings.agentProxyError'
                  : 'settings.agentProxyClipboardError',
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
