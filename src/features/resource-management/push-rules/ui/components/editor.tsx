import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import {
  type Field,
  maxLength,
} from '@/shared/api/gitlab/endpoints/projects/push-rules/rules';
import { t } from '@/shared/lib/i18n';
import { TrashBin } from '@/shared/lib/solid/icons';
import { examples, groups, serverDefault, tabs } from '../../model/draft';
import { PushRulesVM } from '../../model/vm';

export function Editor() {
  const model = useViewModel(PushRulesVM);
  const group = () => groups[model.tab];
  const invalid = (key: Field) => !!model.proposal?.invalid.includes(key);
  const disabled = (key: Field) => !model.writable || !model.available(key);
  return (
    <>
      <p class="gh-hint">
        {t(model.group ? 'pushRules.groupImpact' : 'pushRules.impact')}
      </p>
      {!model.report?.rule && (
        <p class="gh-hint">
          {t(model.group ? 'pushRules.groupEmpty' : 'pushRules.empty')}
        </p>
      )}
      {model.report?.rule?.unknown && (
        <p class="gh-hint">{t('pushRules.readOnly')}</p>
      )}
      <div class="sticky top-0 z-10 -my-2 bg-canvas-default py-2">
        <div
          class="flex flex-wrap gap-1 rounded-lg bg-canvas-muted p-1"
          role="group"
          aria-label={t('pushRules.title')}
        >
          <For each={tabs}>
            {(tab) => {
              const keys: Field[] = [
                ...groups[tab].checks,
                ...groups[tab].patterns,
              ];
              if (tab === 'repository') keys.push('max_file_size');
              return (
                <button
                  type="button"
                  class="gh-btn grow px-2 max-[380px]:px-1 max-[380px]:text-xs"
                  data-push-tab={tab}
                  classList={{ 'gh-btn-quiet': tab !== model.tab }}
                  aria-pressed={tab === model.tab}
                  onClick={() => model.switchTab(tab)}
                >
                  {t(`pushRules.${tab}`)}
                  <Show when={keys.some((key) => key in model.draft)}>
                    <span
                      aria-label={t('approvalDefaults.unsaved')}
                      class="size-1.5 shrink-0 rounded-full"
                      classList={{
                        'bg-[var(--glass-accent)]': !keys.some(invalid),
                        'bg-danger-fg': keys.some(invalid),
                      }}
                    />
                  </Show>
                </button>
              );
            }}
          </For>
        </div>
      </div>
      <div class="grid min-w-0 gap-3">
        <For each={group().checks}>
          {(key) => (
            <Show
              when={model.report && serverDefault(model.report, key)}
              fallback={
                <label class="resource-check">
                  <input
                    name={key}
                    type="checkbox"
                    disabled={disabled(key)}
                    checked={model.getValue(key) === true}
                    ref={(element) => {
                      element.indeterminate =
                        !!model.report?.rule &&
                        !Object.hasOwn(model.report.rule.values, key);
                    }}
                    onChange={(event) =>
                      model.update(key, event.currentTarget.checked)
                    }
                  />
                  <span class="grid min-w-0 gap-1">
                    {t(`pushRules.${key}`)}
                    {!model.available(key) && (
                      <span class="gh-hint">{t('pushRules.locked')}</span>
                    )}
                  </span>
                </label>
              }
            >
              <label class="gh-field resource-feature-level">
                {t(`pushRules.${key}`)}
                <select
                  name={key}
                  class="gh-input"
                  disabled={disabled(key)}
                  value={String(model.getValue(key) ?? '')}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    model.update(
                      key,
                      value === '' ? undefined : value === 'true',
                    );
                  }}
                >
                  <option value="">
                    {t(
                      model.available(key)
                        ? 'management.serverDefault'
                        : 'pushRules.locked',
                    )}
                  </option>
                  <option value="true">{t('protection.yes')}</option>
                  <option value="false">{t('protection.no')}</option>
                </select>
              </label>
            </Show>
          )}
        </For>
      </div>
      <div class="grid min-w-0 gap-3 border-border-subtle border-t pt-3">
        <p class="gh-hint">{t('pushRules.patterns')}</p>
        <For each={group().patterns}>
          {(key) => (
            <label class="gh-field">
              {t(`pushRules.${key}`)}
              <textarea
                class="gh-input resize-y font-mono text-[13px]"
                name={key}
                rows={1}
                dir="ltr"
                spellcheck={false}
                autocomplete="off"
                autocapitalize="off"
                placeholder={examples[key]}
                value={String(model.getValue(key) ?? '')}
                disabled={disabled(key)}
                aria-invalid={invalid(key)}
                onInput={(event) =>
                  model.update(key, event.currentTarget.value)
                }
              />
              {invalid(key) && (
                <span class="gh-error" role="alert">
                  {t('pushRules.patternLimit', { limit: maxLength(key) })}
                </span>
              )}
              {key === 'branch_name_regex' && (
                <span class="gh-hint">{t('pushRules.defaultBranch')}</span>
              )}
            </label>
          )}
        </For>
        <Show when={model.tab === 'repository'}>
          <label class="gh-field">
            {t('pushRules.max_file_size')}
            <input
              class="gh-input"
              name="max_file_size"
              inputmode="numeric"
              autocomplete="off"
              value={String(model.getValue('max_file_size') ?? '')}
              disabled={disabled('max_file_size')}
              aria-invalid={invalid('max_file_size')}
              onInput={(event) =>
                model.update('max_file_size', event.currentTarget.value)
              }
            />
            <Show
              when={invalid('max_file_size')}
              fallback={<span class="gh-hint">{t('pushRules.sizeHint')}</span>}
            >
              <span class="gh-error" role="alert">
                {t('pushRules.invalidSize')}
              </span>
            </Show>
          </label>
        </Show>
      </div>
      <Show when={model.canRemove}>
        <button
          type="button"
          data-push-remove
          class="gh-btn gh-btn-quiet gh-btn-danger justify-self-start"
          disabled={!model.writable || model.dirty}
          onClick={model.remove}
        >
          <TrashBin aria-hidden="true" />
          {t('pushRules.remove')}
        </button>
      </Show>
    </>
  );
}
