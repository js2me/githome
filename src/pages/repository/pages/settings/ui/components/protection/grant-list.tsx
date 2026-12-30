import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For, Show } from 'solid-js';
import type { Access } from '@/shared/api/gitlab/endpoints/protection/rules';
import { type Field, granted, has } from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { Check, Lock, Persons, ShieldCheck } from '@/shared/lib/solid/icons';
import { SettingsVM } from '../../../model/vm';

export const GrantList = (props: { field: Field }) => {
  const model = useViewModel(SettingsVM);
  const keys = () => model.tab === 'keys';
  const levels = () => model.draft?.[props.field] ?? [];
  const options = createMemo<Access[]>(() => {
    if (keys())
      return (model.keys ?? []).map((key) => ({ deploy_key_id: key.id }));
    const groups = model.features.members
      ? model.groups.filter((g) => g.group_access_level >= 30)
      : [];
    return [
      { access_level: 30 },
      { access_level: 40 },
      ...groups.map((g) => ({ group_id: g.group_id })),
    ];
  });
  const locked = createMemo(() =>
    granted(levels()).filter(
      (a) =>
        Boolean(a.deploy_key_id) === keys() &&
        !has(options(), a) &&
        (!a.user_id || !model.features.members || !model.names.has(a.user_id)),
    ),
  );
  const visible = () =>
    [...options(), ...locked()].filter(
      (a) =>
        !keys() ||
        model
          .describe(a)
          .toLowerCase()
          .includes(model.search.trim().toLowerCase()),
    );
  return (
    <>
      <Show when={keys() && model.keys?.length}>
        <div class="shrink-0 px-3 pt-2">
          <input
            class="glass-input w-full rounded-lg px-3 py-2 text-sm"
            type="search"
            aria-label={t('protection.searchKeys')}
            placeholder={t('protection.searchKeys')}
            value={model.search}
            onInput={(e) => model.filter(e.currentTarget.value)}
          />
        </div>
      </Show>
      <div class="min-h-0 overflow-y-auto overscroll-contain p-2">
        <For each={visible()}>
          {(entry) => (
            <button
              type="button"
              data-key-id={entry.deploy_key_id}
              aria-pressed={has(levels(), entry)}
              disabled={locked().includes(entry)}
              class="flex min-h-10 w-full items-center gap-2 rounded-lg p-2.5 text-start text-sm hover:bg-[var(--glass-hover)] disabled:opacity-70 aria-pressed:bg-[var(--glass-selected)]"
              onClick={() => model.toggle(props.field, entry)}
            >
              {locked().includes(entry) ? (
                <Lock aria-hidden="true" className="shrink-0" />
              ) : keys() ? (
                <ShieldCheck aria-hidden="true" className="shrink-0" />
              ) : (
                <Persons aria-hidden="true" className="shrink-0" />
              )}
              <span class="wrap-anywhere min-w-0 flex-1">
                {model.describe(entry)}
              </span>
              {has(levels(), entry) && (
                <Check aria-hidden="true" className="shrink-0" />
              )}
            </button>
          )}
        </For>
        <Show when={keys() && (!model.keys || !visible().length)}>
          <p class="gh-hint p-3" role="status">
            {t(
              !model.keys
                ? 'protection.keyError'
                : model.search
                  ? 'mrMetadata.noMatches'
                  : 'protection.noKeys',
            )}
          </p>
        </Show>
        <Show when={locked().length}>
          <p class="gh-hint px-2 py-2">{t('protection.retained')}</p>
        </Show>
      </div>
    </>
  );
};
