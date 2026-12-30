import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, onCleanup, Show } from 'solid-js';
import {
  type Preview,
  same,
} from '@/shared/api/gitlab/endpoints/projects/badges/contracts';
import {
  badgeError,
  renderBadge,
} from '@/shared/api/gitlab/endpoints/projects/badges/read';
import {
  address,
  placeholders,
  validName,
} from '@/shared/api/gitlab/endpoints/projects/badges/urls';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { badgePreset, presets } from '../../model/draft';
import { BadgesVM } from '../../model/vm';
import { BadgePreview } from './preview';

export function BadgeEditor() {
  const model = useViewModel(BadgesVM);
  const [preview, setPreview] = createSignal<Preview>();
  const [warning, setWarning] = createSignal<MessageKey>();
  const [loading, setLoading] = createSignal(false);
  let request: AbortController | undefined;
  let active: HTMLInputElement | undefined;
  let image!: HTMLInputElement;
  const reset = () => {
    request?.abort();
    request = undefined;
    setPreview(undefined);
    setWarning(undefined);
    setLoading(false);
  };
  onCleanup(() => request?.abort());
  const render = async () => {
    const { draft, scope, report } = model;
    if (!draft?.valid || !report || !model.writable || loading()) return;
    reset();
    const controller = new AbortController();
    request = controller;
    setLoading(true);
    const values = draft.fields;
    const current = () =>
      model.current &&
      model.online &&
      model.draft === draft &&
      !controller.signal.aborted &&
      same(draft.fields, values);
    try {
      const next = await renderBadge(
        scope,
        report,
        values,
        controller.signal,
        current,
      );
      if (!current()) return;
      if (next) setPreview(next);
      else setWarning('badges.templateOnly');
    } catch (error) {
      if (current()) setWarning(badgeError(error).key);
    } finally {
      if (request === controller) setLoading(false);
    }
  };
  const insert = (name: string) => {
    const field = active ?? image;
    field.focus();
    field.setRangeText(
      `%{${name}}`,
      field.selectionStart ?? field.value.length,
      field.selectionEnd ?? field.value.length,
      'end',
    );
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return (
    <Show when={model.draft} keyed>
      {(draft) => (
        <>
          <Show
            when={!draft.initial && !draft.link && !draft.image && !draft.name}
          >
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="gh-hint">{t('badges.preset')}</span>
              <For each={presets}>
                {(id) => (
                  <button
                    type="button"
                    class="gh-btn gh-btn-sm"
                    data-badge-preset={id}
                    onClick={() => {
                      const preset = badgePreset(
                        model.scope.connection.gitlabUrl,
                        id,
                      );
                      if (preset) {
                        reset();
                        draft.apply(preset);
                      }
                    }}
                  >
                    {t(`badges.${id}`)}
                  </button>
                )}
              </For>
            </div>
          </Show>
          <label class="gh-field">
            {t('resourceLabels.name')}
            <input
              name="badge-name"
              class="gh-input"
              autocomplete="off"
              value={draft.name}
              aria-invalid={!validName(draft.name)}
              onInput={(event) => {
                reset();
                draft.change('name', event.currentTarget.value);
              }}
            />
            {!validName(draft.name) && (
              <span class="gh-error">{t('resourceLabels.nameHint')}</span>
            )}
          </label>
          <For each={['link', 'image'] as const}>
            {(key) => (
              <label class="gh-field">
                {t(`badges.${key}`)}
                <input
                  class="gh-input"
                  type="text"
                  inputmode="url"
                  name={`badge-${key}`}
                  required
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck={false}
                  ref={(element) => {
                    if (key === 'image') image = element;
                  }}
                  placeholder="https://"
                  value={draft[key]}
                  aria-invalid={!!draft[key] && !address(draft[key])}
                  onFocus={(event) => {
                    active = event.currentTarget;
                  }}
                  onInput={(event) => {
                    reset();
                    draft.change(key, event.currentTarget.value);
                  }}
                />
              </label>
            )}
          </For>
          <Show
            when={
              (draft.image && !address(draft.image)) ||
              (draft.link && !address(draft.link))
            }
          >
            <span class="gh-error">{t('badges.invalid')}</span>
          </Show>
          <details class="min-w-0">
            <summary class="cursor-pointer text-[13px] text-brand-ink">
              {t('badges.placeholders')}
            </summary>
            <p class="gh-hint my-2">{t('badges.insert')}</p>
            <div class="flex flex-wrap gap-1">
              <For each={placeholders}>
                {(name) => (
                  <button
                    type="button"
                    class="gh-btn gh-btn-sm font-mono"
                    data-placeholder={name}
                    onClick={() => insert(name)}
                  >{`%{${name}}`}</button>
                )}
              </For>
            </div>
          </details>
          {model.scope.kind === 'groups' && (
            <p class="gh-hint">{t('badges.groupHint')}</p>
          )}
          <p class="gh-hint">{t('badges.exposure')}</p>
          {draft.http && <p class="gh-hint">{t('badges.http')}</p>}
          <button
            type="button"
            class="gh-btn justify-self-start"
            data-badge-preview
            disabled={!draft.valid || !model.writable || loading()}
            onClick={() => void render()}
          >
            {t(loading() ? 'common.loading' : 'badges.preview')}
          </button>
          <Show when={warning()} keyed>
            {(key) => (
              <p role="alert" class="gh-hint">
                {t(key)}
              </p>
            )}
          </Show>
          <Show when={preview()} keyed>
            {(result) => (
              <BadgePreview
                preview={result}
                name={draft.name || t('badges.title')}
              />
            )}
          </Show>
          <label class="flex items-start gap-2">
            <input
              name="badge-confirmed"
              type="checkbox"
              class="mt-1"
              checked={draft.confirmed}
              required
              onChange={(event) =>
                draft.acknowledge(event.currentTarget.checked)
              }
            />
            <span>{t('badges.acknowledge')}</span>
          </label>
        </>
      )}
    </Show>
  );
}
