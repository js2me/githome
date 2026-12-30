import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Pencil, Plus, TrashBin } from '@/shared/lib/solid/icons';
import { VersionDialogVM } from '../../model/vm';

export function ReleaseLinks() {
  const model = useViewModel(VersionDialogVM);
  return (
    <section aria-label={t('versionActions.assets')} class="min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-semibold">
          {t('versionActions.assets')} · {model.links.length}
        </h3>
        {model.state?.allowed && (
          <button
            type="button"
            class="gh-btn gh-btn-sm"
            data-version-add-asset
            onClick={() => model.open('addAsset')}
          >
            <Plus aria-hidden="true" />
            {t('versionActions.addAsset')}
          </button>
        )}
      </div>
      <ul class="version-links divide-y divide-border-default">
        <For each={model.links}>
          {(item) => (
            <li class="version-asset" data-version-asset={item.id}>
              <div class="min-w-0 flex-1">
                <Show
                  when={model.linkHref(item.url)}
                  fallback={<span>{item.name}</span>}
                >
                  {(href) => (
                    <a
                      class="font-medium text-[var(--glass-accent)] hover:underline"
                      href={href()}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {item.name}
                    </a>
                  )}
                </Show>
                <p class="gh-hint">
                  {t(`versionActions.${item.link_type}`)}
                  <Show when={model.linkHref(item.url)}>
                    {(href) => <span> · {new URL(href()).host}</span>}
                  </Show>
                  <Show when={model.download(item)}>
                    {(link) => (
                      <a
                        class="ms-2 text-[var(--glass-accent)] hover:underline"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={link().href}
                        title={link().path}
                      >
                        {t('files.download')}
                      </a>
                    )}
                  </Show>
                </p>
              </div>
              {model.state?.allowed && (
                <>
                  <button
                    type="button"
                    class="gh-btn gh-btn-icon gh-btn-quiet"
                    data-version-edit-asset
                    aria-label={t('versionActions.editNamed', {
                      name: item.name,
                    })}
                    onClick={() => model.open('editAsset', item)}
                  >
                    <Pencil aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="gh-btn gh-btn-icon gh-btn-quiet gh-btn-danger"
                    data-version-remove-asset
                    aria-label={t('versionActions.removeNamed', {
                      name: item.name,
                    })}
                    onClick={() => model.open('removeAsset', item)}
                  >
                    <TrashBin aria-hidden="true" />
                  </button>
                </>
              )}
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
