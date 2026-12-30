import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, createMemo, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowRotateRight, Plus, ShieldCheck } from '@/shared/lib/solid/icons';
import { ResourceVM } from '../../model/vm';
import { GroupRuleEditor } from './components/editor';
import { GroupRuleRow } from './components/row';
import './protection.css';

export function GroupProtection() {
  const model = useViewModel(ResourceVM);
  const editor = model.groupRules!;
  let section!: HTMLElement;
  let opener: HTMLElement | null = null;
  const inEditor = createMemo(() => !!editor.draft);
  createEffect(() => {
    const editing = inEditor();
    if (!editing && model.busy) return;
    if (editing && document.activeElement instanceof HTMLElement)
      opener = document.activeElement;
    queueMicrotask(() => {
      if (!section?.isConnected || editing !== inEditor()) return;
      if (editing) {
        const item = section.querySelector<HTMLElement>(
          '[data-group-rule-name]:not([readonly]),[data-group-grants] input',
        );
        item?.focus({ preventScroll: true });
        const parent = section.closest('.resource-body');
        if (parent) parent.scrollTop = 0;
      } else if (opener) {
        (opener.isConnected
          ? opener
          : section.querySelector<HTMLElement>(
              '[data-new-group-rule], [data-refresh-group-rules]',
            )
        )?.focus();
        opener = null;
      }
    });
  });
  return (
    <section
      class="resource-stack group-protection"
      ref={section}
      aria-label={t('protection.title')}
    >
      <Show when={editor.status}>
        {(status) => (
          <p role="status" class="text-brand-ink text-sm">
            {t(status())}
          </p>
        )}
      </Show>
      <Show when={editor.warning}>
        {(warning) => (
          <p role="alert" class="gh-error">
            {t(warning())}
          </p>
        )}
      </Show>
      <Show
        when={inEditor()}
        fallback={
          <>
            <div class="flex flex-wrap items-center gap-2">
              <ShieldCheck
                aria-hidden="true"
                className="size-4 text-fg-muted"
              />
              <h3 class="me-auto font-semibold text-sm">
                {editor.ready
                  ? t('groupRules.count', { count: editor.rules.length })
                  : t('protection.title')}
              </h3>
              <button
                class="gh-btn gh-btn-icon gh-btn-quiet"
                type="button"
                onClick={editor.refresh}
                disabled={model.busy}
                title={t('protection.refresh')}
                aria-label={t('protection.refresh')}
                data-refresh-group-rules
              >
                <ArrowRotateRight aria-hidden="true" />
              </button>
              <Show when={editor.ready}>
                <button
                  class="gh-btn gh-btn-primary"
                  type="button"
                  onClick={() => editor.edit()}
                  data-new-group-rule
                >
                  <Plus aria-hidden="true" />
                  {t('protection.new')}
                </button>
              </Show>
            </div>
            <p class="gh-hint">
              {t(
                editor.unavailable ? 'groupRules.noAccess' : 'groupRules.intro',
              )}
            </p>
            <Show when={!editor.ready && model.busy}>
              <p role="status" class="gh-hint">
                {t('common.loading')}
              </p>
            </Show>
            <Show when={editor.ready}>
              <Show when={editor.rules.length}>
                <input
                  class="gh-input"
                  type="search"
                  data-search-group-rules
                  aria-label={t('protection.findRule')}
                  placeholder={t('protection.findRule')}
                  value={editor.search}
                  onInput={(event) => editor.filter(event.currentTarget.value)}
                />
              </Show>
              <div class="group-protection-list">
                <For
                  each={editor.visible}
                  fallback={
                    <p class="gh-hint py-3">
                      {t(
                        editor.rules.length
                          ? 'palette.noResults'
                          : 'protection.empty',
                      )}
                    </p>
                  }
                >
                  {(rule) => <GroupRuleRow rule={rule} />}
                </For>
              </div>
            </Show>
          </>
        }
      >
        <GroupRuleEditor />
      </Show>
    </section>
  );
}
