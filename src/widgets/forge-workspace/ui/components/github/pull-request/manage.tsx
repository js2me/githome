import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import type { GithubPullActions } from '../../../../model/github/pull-request/actions';
import { ForgeQueryStatus } from '../../query-status';

export const GithubManagePullRequest = observer(
  ({ model }: { model: GithubPullActions }) => {
    const {
      permissions,
      canMerge,
      canChangeState,
      lifecycle,
      mergeMethod,
      mergeMethods,
      busy,
    } = model;
    const lifecycleLabel =
      lifecycle === 'merge'
        ? 'forge.mergePullRequest'
        : lifecycle === 'reopen'
          ? 'forge.reopenPullRequest'
          : 'forge.closePullRequest';
    return (
      <div className="relative">
        <ForgeQueryStatus query={permissions} />
        {lifecycle && (
          <div className="glass-panel absolute end-0 top-full z-10 grid w-max max-w-[min(85vw,24rem)] gap-2 rounded-lg p-3">
            {lifecycle === 'merge' && (
              <select
                aria-label={t('forge.mergeMethod')}
                className={actionClass}
                disabled={busy}
                value={mergeMethod}
                onChange={(event) => {
                  const method = mergeMethods.find(
                    (item) => item === event.target.value,
                  );
                  if (method) model.setMergeMethod(method);
                }}
              >
                {mergeMethods.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="glass-primary inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs"
              disabled={busy}
              onClick={() => void model.confirmLifecycle()}
            >
              {t(lifecycleLabel)} · {t('forge.confirm')}
            </button>
            <button
              type="button"
              className={actionClass}
              disabled={busy}
              onClick={() => model.setLifecycle(null)}
            >
              {t('common.cancel')}
            </button>
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {canMerge && (
            <button
              type="button"
              className="glass-primary inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs"
              disabled={busy || lifecycle !== null}
              onClick={() => model.setLifecycle('merge')}
            >
              {t('forge.mergePullRequest')}
            </button>
          )}
          {canChangeState && (
            <button
              type="button"
              className={actionClass}
              disabled={busy || lifecycle !== null}
              onClick={() =>
                model.setLifecycle(model.state === 'open' ? 'close' : 'reopen')
              }
            >
              {t(
                model.state === 'open'
                  ? 'forge.closePullRequest'
                  : 'forge.reopenPullRequest',
              )}
            </button>
          )}
        </div>
        {model.error && <p role="alert">{model.error}</p>}
      </div>
    );
  },
);
