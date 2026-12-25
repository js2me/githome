import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ReviewFileGroupsSettingsVM } from '../../model/vm';
import { RegexHighlight } from './regex-highlight';

const regexFieldText =
  'm-0 whitespace-pre-wrap px-3 py-2 font-mono font-normal text-sm leading-5 [overflow-wrap:anywhere]';
export const FileGroupEditor = () => {
  const model = useViewModel(ReviewFileGroupsSettingsVM);

  const helpId = createUniqueId();
  const errorId = createUniqueId();
  return (
    <form
      class="mt-3 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        model.save();
      }}
    >
      {!model.editingPreset && (
        <label class="grid gap-1 font-medium text-sm">
          {t('settings.reviewFileGroupsName')}
          <input
            class="glass-input min-w-0 rounded-lg px-3 py-2 text-sm"
            ref={(element) => bindElement(element, () => model.focusField)}
            value={model.draftName}
            onInput={(event) => model.setDraftName(event.target.value)}
            required
          />
        </label>
      )}
      <label class="grid gap-1 font-medium text-sm">
        {t('settings.reviewFileGroupsPatterns')}
        <span class="glass-input relative block min-w-0 rounded-lg">
          <span
            aria-hidden="true"
            class={`${regexFieldText} block min-h-[4.75rem] text-[color:var(--syntax-default)] forced-colors:invisible`}
          >
            <RegexHighlight value={model.draftPatterns} />
            {'\u200b'}
          </span>
          <textarea
            ref={(element) =>
              bindElement(element, () =>
                model.editingPreset ? model.focusField : undefined,
              )
            }
            class={`${regexFieldText} absolute inset-0 size-full resize-none overflow-hidden bg-transparent text-transparent caret-[var(--syntax-default)] selection:bg-brand/25 selection:text-transparent placeholder:text-fg-muted forced-colors:text-[CanvasText] forced-colors:caret-auto`}
            rows={3}
            spellcheck={false}
            value={model.draftPatterns}
            placeholder={'^src/api/\n\\.graphql$'}
            aria-invalid={model.invalidLine !== -1}
            aria-describedby={
              model.invalidLine === -1 ? helpId : `${helpId} ${errorId}`
            }
            onInput={(event) => model.setDraftPatterns(event.target.value)}
            required={!model.editingPreset}
          />
        </span>
      </label>
      <p id={helpId} class="text-fg-muted text-xs">
        {t(
          model.editingPreset
            ? 'settings.reviewFileGroupsPresetPatternsHelp'
            : 'settings.reviewFileGroupsPatternsHelp',
        )}
      </p>
      {model.invalidLine !== -1 && (
        <p
          id={errorId}
          role="alert"
          class="text-red-700 text-sm dark:text-red-300"
        >
          {t('settings.reviewFileGroupsInvalidPattern', {
            line: model.invalidLine + 1,
          })}
        </p>
      )}
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          class="glass-primary rounded-lg px-3 py-2 text-sm"
          disabled={!model.canSave}
        >
          {t('common.save')}
        </button>
        <button
          type="button"
          class="glass-control rounded-lg px-3 py-2 text-sm"
          onClick={model.cancel}
        >
          {t('common.cancel')}
        </button>
        {model.editingPreset ? (
          <button
            type="button"
            class="glass-control ml-auto rounded-lg px-3 py-2 text-sm"
            onClick={model.resetPreset}
          >
            {t('settings.reviewFileGroupsResetPreset')}
          </button>
        ) : (
          model.editing !== 'new' && (
            <button
              type="button"
              class="glass-control ml-auto rounded-lg px-3 py-2 text-red-700 text-sm dark:text-red-300"
              onClick={model.remove}
            >
              {t('settings.reviewFileGroupsRemove')}
            </button>
          )
        )}
      </div>
    </form>
  );
};
