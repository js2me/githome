import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';
import { MirrorBranchFilter } from './branch-filter';
import { MirrorCredentials } from './credentials';

export function PullControls() {
  const model = useViewModel(ResourceVM);
  const tools = model.tools!;
  return (
    <>
      <p class="gh-hint">{t('management.pullTier')}</p>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="gh-btn gh-btn-sm"
          onClick={tools.refreshPull}
        >
          {t('management.check')}
        </button>
        {model.busy && (
          <span aria-live="polite" class="gh-hint">
            {t('common.loading')}
          </span>
        )}
      </div>
      <Show when={tools.pull !== undefined && { data: tools.pull }} keyed>
        {({ data }) => (
          <fieldset
            ref={tools.track}
            class="resource-stack"
            data-mirror-draft
            onInput={tools.edit}
            onChange={tools.edit}
          >
            {data ? (
              <p class="break-all font-medium">
                {data.host} · {data.status}
              </p>
            ) : (
              <p>{t('management.notConfigured')}</p>
            )}
            <MirrorCredentials pull host={data?.host} />
            <MirrorBranchFilter
              protected={data?.only_mirror_protected_branches}
              pattern={data?.mirror_branch_regex}
            />
            <For
              each={
                [
                  'enabled',
                  'mirror_trigger_builds',
                  'mirror_overwrites_diverged_branches',
                ] as const
              }
            >
              {(key) => (
                <label class="resource-check">
                  <input
                    type="checkbox"
                    name={key}
                    checked={data?.[key] ?? false}
                  />
                  {t(`management.${key}`)}
                </label>
              )}
            </For>
            {data?.enabled && tools.edited && (
              <p class="gh-hint">{t('management.syncDraft')}</p>
            )}
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="gh-btn gh-btn-primary"
                disabled={!tools.ready || !tools.edited}
                onClick={(event) => {
                  const form = event.currentTarget.form!;
                  tools.updatePull(() => new FormData(form));
                }}
              >
                {t('common.save')}
              </button>
              {data?.enabled && (
                <>
                  <button
                    type="button"
                    class="gh-btn"
                    disabled={!tools.ready || tools.edited}
                    onClick={() => void tools.syncPull(false)}
                  >
                    {t('management.sync')}
                  </button>
                  {data.status === 'failed' && (
                    <button
                      type="button"
                      class="gh-btn"
                      disabled={!tools.ready || tools.edited}
                      onClick={() => void tools.syncPull(true)}
                    >
                      {t('management.forcePull')}
                    </button>
                  )}
                </>
              )}
            </div>
          </fieldset>
        )}
      </Show>
      {tools.message && <p role="status">{tools.message}</p>}
    </>
  );
}
