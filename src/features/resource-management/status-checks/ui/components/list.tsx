import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { coverage, signature } from '../../model/draft';
import { StatusServicesVM } from '../../model/vm';

export function ServiceList() {
  const model = useViewModel(StatusServicesVM);
  return (
    <>
      <p class="gh-hint">{t('statusServices.effect')}</p>
      <ul class="min-w-0 divide-y divide-border-subtle">
        <For
          each={model.report?.services}
          fallback={
            <li class="py-3 text-fg-muted">{t('statusServices.empty')}</li>
          }
        >
          {(item) => (
            <li
              class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 py-3 first:pt-0 last:pb-0"
              data-status-id={item.id}
            >
              <strong class="font-semibold">
                <bdi>{item.name}</bdi>
              </strong>
              <div class="col-start-2 row-start-1 flex min-w-0 items-center gap-1 sm:row-span-3">
                <Show
                  when={model.available(item)}
                  fallback={
                    <span class="gh-hint">{t('approvalRules.readOnly')}</span>
                  }
                >
                  <button
                    type="button"
                    data-status-edit
                    class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
                    disabled={!model.writable}
                    title={t('statusServices.edit')}
                    aria-label={`${t('statusServices.edit')} · ${item.name}`}
                    onClick={() => model.start(item)}
                  >
                    <Pencil aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-status-remove
                    class="gh-btn gh-btn-icon gh-btn-quiet gh-btn-danger shrink-0"
                    disabled={!model.writable}
                    title={t('statusServices.remove')}
                    aria-label={`${t('statusServices.remove')} · ${item.name}`}
                    onClick={() => model.start(item, true)}
                  >
                    <TrashBin aria-hidden="true" className="text-danger-fg" />
                  </button>
                </Show>
              </div>
              <code
                class="col-span-2 text-[13px] sm:col-span-1"
                classList={{ 'gh-error': !item.endpoint.secure }}
              >
                {item.endpoint.origin}
              </code>
              <p class="gh-hint col-span-2 sm:col-span-1">
                <span
                  classList={{
                    'text-[var(--glass-accent)]': item.hmac === true,
                  }}
                >
                  {signature(item.hmac)}
                </span>
                {' · '}
                <bdi>{coverage(item.branches)}</bdi>
              </p>
            </li>
          )}
        </For>
      </ul>
      <Show when={!model.report?.branches}>
        <p class="gh-hint">{t('statusServices.missingBranches')}</p>
      </Show>
    </>
  );
}
