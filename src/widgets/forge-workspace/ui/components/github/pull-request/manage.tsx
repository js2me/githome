import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { actionClass } from '@/widgets/request-review/ui/components/header/action-classes';
import type { GithubPullActions } from '../../../../model/github/pull-request/actions';
import { ForgeQueryStatus } from '../../query-status';
export const GithubManagePullRequest = ({
  model,
}: {
  model: GithubPullActions;
}) => {
  const lifecycleLabel = derived(() =>
    model.lifecycle === 'merge'
      ? 'forge.mergePullRequest'
      : model.lifecycle === 'reopen'
        ? 'forge.reopenPullRequest'
        : 'forge.closePullRequest',
  );
  return (
    <div class="relative">
      <ForgeQueryStatus query={model.permissions} />
      {model.lifecycle && (
        <div class="glass-panel absolute end-0 top-full z-10 grid w-max max-w-[min(85vw,24rem)] gap-2 rounded-lg p-3">
          {model.lifecycle === 'merge' && (
            <select
              aria-label={t('forge.mergeMethod')}
              class={actionClass}
              disabled={model.busy}
              value={model.mergeMethod}
              onChange={(event) => {
                const method = model.mergeMethods.find(
                  (item) => item === event.target.value,
                );
                if (method) model.setMergeMethod(method);
              }}
            >
              {model.mergeMethods.map((method) => (
                <option value={method}>{method}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            class="glass-primary inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs"
            disabled={model.busy}
            onClick={() => void model.confirmLifecycle()}
          >
            {t(lifecycleLabel.value)} · {t('forge.confirm')}
          </button>
          <button
            type="button"
            class={actionClass}
            disabled={model.busy}
            onClick={() => model.setLifecycle(null)}
          >
            {t('common.cancel')}
          </button>
        </div>
      )}
      <div class="flex flex-wrap gap-1.5">
        {model.canMerge && (
          <button
            type="button"
            class="glass-primary inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs"
            disabled={model.busy || model.lifecycle !== null}
            onClick={() => model.setLifecycle('merge')}
          >
            {t('forge.mergePullRequest')}
          </button>
        )}
        {model.canChangeState && (
          <button
            type="button"
            class={actionClass}
            disabled={model.busy || model.lifecycle !== null}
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
};
