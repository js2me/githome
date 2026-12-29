import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../model/vm';

export function MirrorControls() {
  const model = useViewModel(ResourceVM);
  const tools = model.tools!;
  const button = 'glass-control rounded-md px-2 py-1 text-xs';
  let password!: HTMLInputElement;
  return (
    <div class="grid gap-3">
      <div class="flex justify-between gap-2">
        <span class="text-fg-muted">{t('management.mirrorPrivacy')}</span>
        <button type="button" class={button} onClick={tools.refresh}>
          {t('management.check')}
        </button>
      </div>
      <For each={tools.mirrors}>
        {(mirror) => (
          <section class="grid gap-2 rounded-md border border-[var(--glass-border)] p-3">
            <p class="break-all font-medium">
              #{mirror.id} · {mirror.host} · {mirror.status}
            </p>
            {mirror.lastSuccess && (
              <p class="text-fg-muted text-xs">
                {t('management.lastSuccess')}{' '}
                {new Date(mirror.lastSuccess).toLocaleString()}
              </p>
            )}
            <For
              each={
                [
                  'enabled',
                  'only_protected_branches',
                  'keep_divergent_refs',
                ] as const
              }
            >
              {(key) => (
                <label>
                  <input
                    type="checkbox"
                    checked={mirror[key]}
                    onClick={(event) => {
                      event.preventDefault();
                      void tools.change(mirror, key);
                    }}
                  />{' '}
                  {t(`management.${key}`)}
                </label>
              )}
            </For>
            <div class="flex flex-wrap gap-2">
              <For each={['sync', 'publicKey', 'delete'] as const}>
                {(key) => (
                  <button
                    type="button"
                    disabled={key === 'sync' && !mirror.enabled}
                    class={button}
                    onClick={() => void tools.change(mirror, key)}
                  >
                    {t(`management.${key}`)}
                  </button>
                )}
              </For>
            </div>
          </section>
        )}
      </For>
      {tools.publicKey && (
        <code class="select-all break-all text-xs">{tools.publicKey}</code>
      )}
      <details>
        <summary class="cursor-pointer font-medium">
          {t('management.addMirror')}
        </summary>
        <div class="mt-2 grid gap-2">
          <label class="grid gap-1">
            {t('management.mirrorUrl')}
            <input
              name="mirror"
              type="password"
              autocomplete="new-password"
              placeholder="ssh://git@host/group/project.git"
              class="glass-input rounded-lg px-3 py-2"
            />
          </label>
          <label class="grid gap-1">
            {t('management.password')}
            <input
              name="password"
              ref={password}
              type="password"
              autocomplete="new-password"
              class="glass-input rounded-lg px-3 py-2"
            />
          </label>
          <label>
            <input type="checkbox" checked name="protected" />{' '}
            {t('management.only_protected_branches')}
          </label>
          <label>
            <input type="checkbox" checked name="divergent" />{' '}
            {t('management.keep_divergent_refs')}
          </label>
          <button
            type="button"
            class="glass-primary rounded-lg px-3 py-2"
            onClick={(event) => {
              const form = new FormData(event.currentTarget.form!);
              password.value = '';
              void tools.create(form);
            }}
          >
            {t('management.addMirror')}
          </button>
        </div>
      </details>
      <p role="status">{tools.message}</p>
    </div>
  );
}
