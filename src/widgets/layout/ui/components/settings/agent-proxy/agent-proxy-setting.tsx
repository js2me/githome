import { observer } from 'mobx-react-lite';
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

export const AgentProxySetting = observer(
  ({ model }: { model: AgentProxySettings }) => {
    const { activeLabel, mode, busy, failed, clipboard, credential, grants } =
      model;
    return (
      <section className="mt-6" aria-labelledby="settings-agent-proxy">
        <h3 id="settings-agent-proxy" className="font-semibold text-lg">
          {t('settings.agentProxy')}
        </h3>
        <p className="mt-1 mb-4 text-fg-muted text-sm">
          {t('settings.agentProxyDescription')}
        </p>

        <div className="glass-panel divide-y divide-border-default rounded-xl">
          <div className="grid gap-2 p-4">
            <p className="text-sm">
              {activeLabel
                ? t('settings.agentProxyActive', { connection: activeLabel })
                : t('settings.agentProxyNoConnection')}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1 font-semibold text-xs">
                {t('settings.agentProxyMode')}
                <select
                  className="glass-input rounded-lg px-2 py-1.5 text-sm"
                  value={mode}
                  disabled={!activeLabel || busy || Boolean(credential)}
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
                className="glass-primary cursor-pointer rounded-lg px-3 py-1.5 font-semibold text-sm disabled:cursor-not-allowed disabled:opacity-60"
                type="button"
                disabled={!activeLabel || busy || Boolean(credential)}
                onClick={model.create}
              >
                {t('settings.agentProxyCreate')}
              </button>
            </div>
            {mode === 'write' && (
              <p className="text-fg-muted text-xs">
                {t('settings.agentProxyWriteDescription')}
              </p>
            )}
          </div>

          {credential && (
            <div className="grid gap-3 p-4">
              <p className="text-fg-muted text-sm" role="status">
                {t('settings.agentProxyTokenOnce')}
              </p>
              <div className="flex items-end gap-2">
                <label className="grid min-w-0 flex-1 gap-1 font-semibold text-xs">
                  {t('settings.agentProxyUrl')}
                  <input
                    className={valueClass}
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    readOnly
                    value={credential.grant.baseUrl}
                  />
                </label>
                <button
                  type="button"
                  className={actionClass}
                  onClick={() =>
                    void model.copy('url', credential.grant.baseUrl)
                  }
                >
                  {t(
                    clipboard === 'url'
                      ? 'settings.agentProxyCopied'
                      : 'settings.agentProxyCopyUrl',
                  )}
                </button>
              </div>
              <div className="flex items-end gap-2">
                <label className="grid min-w-0 flex-1 gap-1 font-semibold text-xs">
                  {t('settings.agentProxyToken')}
                  <input
                    className={valueClass}
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    readOnly
                    value={credential.token}
                  />
                </label>
                <button
                  type="button"
                  className={actionClass}
                  onClick={() => void model.copy('token', credential.token)}
                >
                  {t(
                    clipboard === 'token'
                      ? 'settings.agentProxyCopied'
                      : 'settings.agentProxyCopyToken',
                  )}
                </button>
              </div>
              <button
                type="button"
                className={`${actionClass} justify-self-end`}
                onClick={model.dismissCredential}
              >
                {t('settings.agentProxyHideToken')}
              </button>
            </div>
          )}

          <div className="grid gap-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-sm">
                {t('settings.agentProxyGrants')}
              </h4>
              <button
                type="button"
                className={actionClass}
                disabled={busy}
                onClick={model.load}
              >
                {t('settings.agentProxyRefresh')}
              </button>
            </div>
            {grants.length > 0 ? (
              <ul className="grid gap-2">
                {grants.map((grant) => (
                  <li
                    key={grant.id}
                    className="flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        <span className="font-semibold">
                          {model.labelFor(grant)}
                        </span>
                        <span className="text-fg-muted text-xs">
                          {t(modes[grant.mode])}
                        </span>
                      </p>
                      <code className="break-all font-mono text-fg-muted text-xs">
                        {grant.baseUrl}
                      </code>
                    </div>
                    <button
                      type="button"
                      className={actionClass}
                      disabled={busy}
                      onClick={() => void model.revoke(grant.id)}
                    >
                      {t('settings.agentProxyRevoke')}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-sm" role="status">
                {t(
                  busy
                    ? 'settings.agentProxyLoading'
                    : 'settings.agentProxyEmpty',
                )}
              </p>
            )}
            {(failed || clipboard === 'failed') && (
              <p
                className="text-red-700 text-sm dark:text-red-300"
                role="alert"
              >
                {t(
                  failed
                    ? 'settings.agentProxyError'
                    : 'settings.agentProxyClipboardError',
                )}
              </p>
            )}
          </div>
        </div>
      </section>
    );
  },
);
