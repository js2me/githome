import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import {
  validColor,
  validName,
} from '@/shared/api/gitlab/endpoints/projects/labels/normalize';
import { t } from '@/shared/lib/i18n';
import { palette, preview } from '../../model/draft';
import { LabelsVM } from '../../model/vm';

export function LabelEditor() {
  const model = useViewModel(LabelsVM);
  return (
    <Show when={model.draft} keyed>
      {(draft) => (
        <>
          <label class="gh-field">
            {t('resourceLabels.name')}
            <input
              type="text"
              name="label-name"
              required
              class="gh-input"
              value={draft.name}
              autocomplete="off"
              autocapitalize="off"
              aria-invalid={
                !!draft.name && (!validName(draft.name) || !!model.duplicate)
              }
              onInput={(event) =>
                draft.change('name', event.currentTarget.value)
              }
            />
            <Show
              when={model.duplicate || (draft.name && !validName(draft.name))}
            >
              <span class="gh-error">
                {t(
                  model.duplicate
                    ? 'resourceLabels.duplicate'
                    : 'resourceLabels.nameHint',
                )}
              </span>
            </Show>
          </label>
          <div class="gh-field">
            <label for="resource-label-color">
              {t('resourceLabels.color')}
            </label>
            <div class="label-preview">
              <input
                type="color"
                class="label-swatch"
                name="label-color-picker"
                aria-label={t('resourceLabels.color')}
                value={validColor(draft.color) ? draft.color : palette[5]}
                onInput={(event) =>
                  draft.change('color', event.currentTarget.value)
                }
              />
              <input
                type="text"
                class="gh-input font-mono"
                id="resource-label-color"
                name="label-color"
                aria-invalid={!validColor(draft.color)}
                required
                value={draft.color}
                autocomplete="off"
                onInput={(event) =>
                  draft.change('color', event.currentTarget.value)
                }
              />
              <span class="label-chip" style={preview(draft.color)}>
                <bdi>{draft.name || t('resourceLabels.title')}</bdi>
              </span>
            </div>
            <Show when={!validColor(draft.color)}>
              <span class="gh-error">{t('resourceLabels.badColor')}</span>
            </Show>
            <div class="label-palette">
              <For each={palette}>
                {(color) => (
                  <button
                    type="button"
                    title={color}
                    aria-label={color}
                    aria-pressed={draft.color.toLowerCase() === color}
                    style={{ 'background-color': color }}
                    onClick={() => draft.change('color', color)}
                  />
                )}
              </For>
            </div>
          </div>
          <label class="gh-field">
            {t('resourceLabels.description')}
            <textarea
              rows={2}
              class="gh-input resize-y"
              name="label-description"
              value={draft.description}
              onInput={(event) =>
                draft.change('description', event.currentTarget.value)
              }
            />
          </label>
          <Show when={model.scope.kind === 'projects' && !draft.archived}>
            <label class="gh-field">
              {t('resourceLabels.priorityField')}
              <input
                type="text"
                inputmode="numeric"
                class="gh-input"
                name="label-priority"
                aria-invalid={!draft.priorityValid}
                value={draft.priority}
                autocomplete="off"
                onInput={(event) =>
                  draft.change('priority', event.currentTarget.value)
                }
              />
              <span class="gh-hint">{t('resourceLabels.priorityHint')}</span>
            </label>
          </Show>
          <label class="flex items-start gap-2">
            <input
              type="checkbox"
              class="mt-0.5"
              name="label-archive"
              checked={draft.archived}
              onChange={(event) => draft.archive(event.currentTarget.checked)}
            />
            <span class="grid gap-1">
              {t('resourceLabels.archive')}
              {draft.archived && (
                <span class="gh-hint">{t('resourceLabels.archiveHint')}</span>
              )}
            </span>
          </label>
        </>
      )}
    </Show>
  );
}
