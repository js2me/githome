import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { CodexCliSettings } from '../../model/integrations/codex-cli-settings';

export const CodexCliSetting = observer(
  ({ model }: { model: CodexCliSettings }) => {
    const { status, checking, failed } = model;

    return (
      <section aria-labelledby="settings-integrations">
        <h3 id="settings-integrations" className="font-semibold text-lg">
          {t('settings.integrations')}
        </h3>
        <p className="mt-1 mb-5 text-fg-muted text-sm">
          {t('settings.codexDescription')}
        </p>
        <div className="glass-panel divide-y divide-border-default rounded-xl">
          <label className="flex items-center justify-between gap-3 px-4 py-4">
            <span className="font-semibold text-sm">
              {t('settings.codexEnable')}
            </span>
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-brand"
              checked={model.enabled}
              onChange={(event) => model.setEnabled(event.target.checked)}
            />
          </label>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4 text-sm">
            <button
              type="button"
              className="glass-control rounded-lg px-3 py-2 font-semibold"
              disabled={checking}
              onClick={() => void model.check()}
            >
              {t(checking ? 'settings.codexChecking' : 'settings.codexCheck')}
            </button>
            <p className="text-fg-muted" role="status" aria-live="polite">
              {failed && t('settings.codexCheckFailed')}
              {!checking && status?.loggedIn && t('settings.codexReady')}
              {!checking &&
                !failed &&
                status?.installed &&
                !status.loggedIn && (
                  <>
                    {t('settings.codexSignInHint')}{' '}
                    <code className="font-mono">codex login</code>
                  </>
                )}
              {!checking &&
                status &&
                !status.installed &&
                t('settings.codexNotFound')}
              {!checking && status?.version && (
                <span className="ms-2 font-mono">{status.version}</span>
              )}
            </p>
          </div>
        </div>
      </section>
    );
  },
);
