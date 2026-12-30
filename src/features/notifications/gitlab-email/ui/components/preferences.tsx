import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { levels } from '@/shared/api/gitlab/endpoints/projects/notification-settings/contracts';
import { t } from '@/shared/lib/i18n';
import { GitLabEmailVM } from '../../model/vm';
import { CustomEvents } from './events';

export function Preferences() {
  const model = useViewModel(GitLabEmailVM);
  const inherited = () => {
    const inherited = model.inheritance;
    if (!inherited) return t('common.loading');
    if (inherited.kind === 'group')
      return t('gitlabEmail.inherited', {
        path: inherited.path,
        level: t(`gitlabEmail.${inherited.level}`),
      });
    return t(
      inherited.kind === 'account'
        ? 'gitlabEmail.account'
        : 'gitlabEmail.unknown',
    );
  };
  return (
    <div class="grid min-w-0 gap-3">
      <p class="gh-hint">
        {t(
          model.scope.kind === 'groups'
            ? 'gitlabEmail.group'
            : 'gitlabEmail.project',
        )}
      </p>
      {model.report?.access.muted && (
        <p role="status" class="rounded-md bg-canvas-muted p-2 text-[13px]">
          {t('gitlabEmail.muted')}
        </p>
      )}
      <label class="gh-field">
        {t('gitlabEmail.level')}
        <select
          class="gh-input"
          name="mail-level"
          value={model.level}
          disabled={!model.editable || model.hasEventEdits}
          onChange={(event) => model.selectLevel(event.currentTarget.value)}
        >
          <For each={levels}>
            {(level) => (
              <option value={level}>{t(`gitlabEmail.${level}`)}</option>
            )}
          </For>
        </select>
        <span class="gh-hint" aria-live="polite">
          {model.level === 'global'
            ? inherited()
            : model.hasEventEdits
              ? t('gitlabEmail.pending')
              : t(`gitlabEmail.${model.level}Hint`)}
        </span>
      </label>
      <Show when={model.custom}>
        <Show
          when={!model.activating}
          fallback={
            <p class="rounded-md bg-canvas-muted p-3 text-[13px]">
              {t('gitlabEmail.activation')}
            </p>
          }
        >
          <CustomEvents />
        </Show>
      </Show>
    </div>
  );
}
