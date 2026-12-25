import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, Show } from 'solid-js';
import {
  type CiSource,
  sources,
} from '@/entities/notifications/model/subscription';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import type { RepositoryNotificationsVM } from '../../model/vm';

const input = 'glass-input h-10 min-w-0 w-full rounded-lg px-3 font-normal';
export const CiEditor = () => {
  const model = useViewModel<RepositoryNotificationsVM>();

  const id = createUniqueId();

  return (
    <Show when={model.editor} keyed>
      {(editor) => {
        const pattern = () => editor.source === 'tagPattern';
        return (
          <form
            ref={(element) => bindElement(element, () => editor.form)}
            class="grid min-w-0 gap-4 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              model.save();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') model.cancel();
            }}
          >
            <h4 class="font-semibold">
              {t(
                editor.isJob
                  ? 'notifications.jobRule'
                  : 'notifications.pipelineRule',
              )}
            </h4>
            <div class="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label class="grid min-w-0 gap-1 font-medium">
                {t('notifications.runs')}
                <select
                  class={input}
                  value={editor.source}
                  onChange={(e) =>
                    editor.setSource(e.currentTarget.value as CiSource)
                  }
                >
                  <For each={sources}>
                    {(source) => (
                      <option value={source}>
                        {t(`notifications.source.${source}`)}
                      </option>
                    )}
                  </For>
                </select>
              </label>
              {editor.needsRef && (
                <div class="grid min-w-0 gap-1">
                  <label class="font-medium" for={`${id}-ref`}>
                    {t(
                      pattern()
                        ? 'notifications.tagPattern'
                        : editor.source === 'branch'
                          ? 'files.branch'
                          : 'pipelines.tag',
                    )}
                  </label>
                  <input
                    id={`${id}-ref`}
                    class={input}
                    required
                    list={pattern() ? undefined : `${id}-refs`}
                    placeholder={pattern() ? 'release-*' : undefined}
                    aria-describedby={
                      pattern() ? `${id}-pattern-help` : undefined
                    }
                    value={editor.ref}
                    autocomplete="off"
                    autoCapitalize="none"
                    autocorrect="off"
                    spellcheck={false}
                    onFocus={() => editor.setField('ref')}
                    onBlur={() => editor.setField(null)}
                    onInput={(e) => editor.setRef(e.currentTarget.value)}
                  />
                  {pattern() && (
                    <p id={`${id}-pattern-help`} class="text-fg-muted text-xs">
                      {t('notifications.tagPatternHelp')}
                    </p>
                  )}
                </div>
              )}
              {editor.isJob && (
                <label class="grid min-w-0 gap-1 font-medium">
                  {t('notifications.jobName')}
                  <input
                    class={input}
                    required
                    list={`${id}-jobs`}
                    value={editor.job}
                    autocomplete="off"
                    placeholder="deploy-prod"
                    onFocus={() => editor.setField('job')}
                    onBlur={() => editor.setField(null)}
                    onInput={(e) => editor.setJob(e.currentTarget.value)}
                  />
                </label>
              )}
              <datalist id={`${id}-refs`}>
                {editor.field === 'ref' &&
                  editor.suggestions.map((value) => <option value={value} />)}
              </datalist>
              <datalist id={`${id}-jobs`}>
                {editor.field === 'job' &&
                  editor.suggestions.map((value) => <option value={value} />)}
              </datalist>
            </div>
            <fieldset class="flex flex-wrap gap-x-5 gap-y-1">
              <legend class="sr-only">{t('notifications.events')}</legend>
              <For each={editor.options}>
                {(event) => (
                  <label class="flex min-h-9 cursor-pointer items-center gap-2">
                    <input
                      class="size-4 shrink-0 accent-brand"
                      type="checkbox"
                      checked={editor.events.includes(event)}
                      onChange={() => editor.toggle(event)}
                    />
                    {t(`notifications.ci.${event}`)}
                  </label>
                )}
              </For>
            </fieldset>
            <div class="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                class="glass-control min-h-9 rounded-lg px-4"
                onClick={model.cancel}
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                class="glass-primary min-h-9 rounded-lg px-4 font-semibold disabled:opacity-50"
                disabled={!editor.valid}
              >
                {t('common.save')}
              </button>
            </div>
          </form>
        );
      }}
    </Show>
  );
};
