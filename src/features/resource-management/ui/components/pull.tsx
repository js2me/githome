import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../model/vm';

export function PullControls() {
  const model = useViewModel(ResourceVM);
  const tools = model.tools!;
  const [pattern, setPattern] = createSignal(false);
  const control = 'glass-input min-w-0 rounded-lg px-3 py-2';
  const button = 'glass-control rounded-md px-2 py-1 text-xs';
  return (
    <>
      <p class="text-fg-muted text-xs">{t('management.pullTier')}</p>
      <button type="button" class={button} onClick={tools.refreshPull}>
        {t('management.check')}
      </button>
      <Show when={tools.pull !== undefined && { data: tools.pull }} keyed>
        {({ data }) => {
          let password!: HTMLInputElement;
          const filter = data?.mirror_branch_regex
            ? 'pattern'
            : data?.only_mirror_protected_branches
              ? 'protected'
              : 'all';
          setPattern(filter === 'pattern');
          return (
            <>
              {data ? (
                <p class="break-all">
                  {data.host} · {data.status}
                </p>
              ) : (
                <p>{t('management.notConfigured')}</p>
              )}
              <label class="grid gap-1">
                {t('management.pullUrl')}
                <input
                  name="url"
                  type="password"
                  autocomplete="new-password"
                  class={control}
                />
              </label>
              <div class="grid grid-cols-2 gap-2">
                <label class="grid gap-1">
                  {t('team.account')}
                  <input name="user" autocomplete="off" class={control} />
                </label>
                <label class="grid gap-1">
                  {t('management.password')}
                  <input
                    name="password"
                    type="password"
                    autocomplete="new-password"
                    ref={password}
                    class={control}
                  />
                </label>
              </div>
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
                  <label>
                    <input
                      type="checkbox"
                      name={key}
                      checked={data?.[key] ?? false}
                    />{' '}
                    {t(`management.${key}`)}
                  </label>
                )}
              </For>
              <select
                name="filter"
                class={control}
                aria-label={t('management.branchFilter')}
                value={filter}
                onChange={(event) =>
                  setPattern(event.currentTarget.value === 'pattern')
                }
              >
                <option value="all">{t('management.allBranches')}</option>
                <option value="protected">
                  {t('management.only_protected_branches')}
                </option>
                <option value="pattern">{t('management.regex')}</option>
              </select>
              {pattern() && (
                <input
                  name="pattern"
                  class={control}
                  value={data?.mirror_branch_regex ?? ''}
                  aria-label={t('management.regex')}
                />
              )}
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  class="glass-primary rounded-md px-3 py-2"
                  onClick={(event) => {
                    const form = new FormData(event.currentTarget.form!);
                    password.value = '';
                    void tools.updatePull(form);
                  }}
                >
                  {t('common.save')}
                </button>
                {data?.enabled && (
                  <>
                    <button
                      type="button"
                      class={button}
                      onClick={() => void tools.syncPull(false)}
                    >
                      {t('management.sync')}
                    </button>
                    <button
                      type="button"
                      class={button}
                      onClick={() => void tools.syncPull(true)}
                    >
                      {t('management.forcePull')}
                    </button>
                  </>
                )}
              </div>
            </>
          );
        }}
      </Show>
      {tools.message && <p role="status">{tools.message}</p>}
    </>
  );
}
