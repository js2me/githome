import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import type { ReviewFileGroupsSettingsVM } from '../../model/vm';

export const FileGroupEditor = observer(
  ({ model }: { model: ReviewFileGroupsSettingsVM }) => {
    const helpId = useId();
    const errorId = useId();
    const { invalidLine } = model;

    return (
      <form
        className="mt-3 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          model.save();
        }}
      >
        {!model.editingPreset && (
          <label className="grid gap-1 font-medium text-sm">
            {t('settings.reviewFileGroupsName')}
            <input
              className="glass-input min-w-0 rounded-lg px-3 py-2 text-sm"
              ref={model.focusField}
              value={model.draftName}
              onChange={(event) => model.setDraftName(event.target.value)}
              required
            />
          </label>
        )}
        <label className="grid gap-1 font-medium text-sm">
          {t('settings.reviewFileGroupsPatterns')}
          <textarea
            ref={model.editingPreset ? model.focusField : undefined}
            className="glass-input min-w-0 rounded-lg px-3 py-2 font-mono text-sm"
            rows={3}
            spellCheck={false}
            value={model.draftPatterns}
            placeholder={'^src/api/\n\\.graphql$'}
            aria-invalid={invalidLine !== -1}
            aria-describedby={
              invalidLine === -1 ? helpId : `${helpId} ${errorId}`
            }
            onChange={(event) => model.setDraftPatterns(event.target.value)}
            required={!model.editingPreset}
          />
        </label>
        <p id={helpId} className="text-fg-muted text-xs">
          {t(
            model.editingPreset
              ? 'settings.reviewFileGroupsPresetPatternsHelp'
              : 'settings.reviewFileGroupsPatternsHelp',
          )}
        </p>
        {invalidLine !== -1 && (
          <p
            id={errorId}
            role="alert"
            className="text-red-700 text-sm dark:text-red-300"
          >
            {t('settings.reviewFileGroupsInvalidPattern', {
              line: invalidLine + 1,
            })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="glass-primary rounded-lg px-3 py-2 text-sm"
            disabled={!model.canSave}
          >
            {t('common.save')}
          </button>
          <button
            type="button"
            className="glass-control rounded-lg px-3 py-2 text-sm"
            onClick={model.cancel}
          >
            {t('common.cancel')}
          </button>
          {model.editingPreset ? (
            <button
              type="button"
              className="glass-control ml-auto rounded-lg px-3 py-2 text-sm"
              onClick={model.resetPreset}
            >
              {t('settings.reviewFileGroupsResetPreset')}
            </button>
          ) : (
            model.editing !== 'new' && (
              <button
                type="button"
                className="glass-control ml-auto rounded-lg px-3 py-2 text-red-700 text-sm dark:text-red-300"
                onClick={model.remove}
              >
                {t('settings.reviewFileGroupsRemove')}
              </button>
            )
          )}
        </div>
      </form>
    );
  },
);
