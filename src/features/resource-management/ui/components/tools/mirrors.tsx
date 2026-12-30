import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { ResourceVM } from '../../../model/vm';
import { MirrorEditor } from './mirror-editor';
import { NewMirror } from './new-mirror';

export function MirrorControls() {
  const model = useViewModel(ResourceVM);
  const tools = model.tools!;
  const button = 'gh-btn gh-btn-sm';

  return (
    <Show when={!tools.editing} fallback={<MirrorEditor />}>
      <div class="resource-stack">
        <div class="resource-stack">
          <span class="gh-hint">{t('management.mirrorPrivacy')}</span>
          <button type="button" class={button} onClick={tools.refresh}>
            {t('management.check')}
          </button>
        </div>
        <NewMirror />
        {tools.message && <p role="status">{tools.message}</p>}
        {model.busy && (
          <span aria-live="polite" class="gh-hint">
            {t('common.loading')}
          </span>
        )}
        {tools.ready && !tools.mirrors.length && (
          <p class="gh-hint">{t('management.noMirrors')}</p>
        )}
        <For each={tools.mirrors}>
          {(mirror) => (
            <section class="grid gap-2 rounded-md border border-[var(--glass-border)] p-3">
              <p class="break-all font-medium">
                #{mirror.id} · {mirror.host} · {mirror.status}
              </p>
              {mirror.lastSuccess && (
                <p class="gh-hint">
                  {t('management.lastSuccess')}{' '}
                  {new Date(mirror.lastSuccess).toLocaleString()}
                </p>
              )}
              <p class="gh-hint break-all">
                {mirror.pattern ||
                  t(
                    mirror.only_protected_branches
                      ? 'management.only_protected_branches'
                      : 'management.allBranches',
                  )}
                {mirror.keep_divergent_refs &&
                  ` · ${t('management.keep_divergent_refs')}`}
              </p>
              <label class="resource-check">
                <input
                  type="checkbox"
                  disabled={!tools.ready}
                  checked={mirror.enabled}
                  onClick={(event) => {
                    event.preventDefault();
                    void tools.change(mirror, 'enabled');
                  }}
                />
                {t('management.enabled')}
              </label>
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  class={button}
                  disabled={!tools.ready}
                  onClick={() => tools.openEditor(mirror)}
                >
                  {t('management.edit')}
                </button>
                <For
                  each={
                    mirror.ssh
                      ? (['sync', 'publicKey', 'delete'] as const)
                      : (['sync', 'delete'] as const)
                  }
                >
                  {(key) => (
                    <button
                      type="button"
                      data-mirror-action={key}
                      disabled={
                        !tools.ready || (key === 'sync' && !mirror.enabled)
                      }
                      class={
                        key === 'delete'
                          ? 'gh-btn gh-btn-sm gh-btn-danger'
                          : button
                      }
                      onClick={() => void tools.change(mirror, key)}
                    >
                      {t(`management.${key}`)}
                    </button>
                  )}
                </For>
              </div>
              {tools.publicKey?.id === mirror.id && (
                <div class="flex min-w-0 items-start gap-2">
                  <code class="select-all break-all text-xs">
                    {tools.publicKey.text}
                  </code>
                  <CopyButton
                    className="gh-btn gh-btn-sm gh-btn-icon"
                    iconOnly
                    label={t('files.copy')}
                    value={tools.publicKey.text}
                  />
                </div>
              )}
            </section>
          )}
        </For>
      </div>
    </Show>
  );
}
