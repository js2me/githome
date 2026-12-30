import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { validTitle } from '@/shared/api/gitlab/endpoints/projects/milestones/normalize';
import { t } from '@/shared/lib/i18n';
import { MilestonesVM } from '../../model/vm';

export function MilestoneEditor() {
  const model = useViewModel(MilestonesVM);
  return (
    <Show when={model.draft} keyed>
      {(draft) => (
        <>
          <label class="gh-field">
            {t('resourceLabels.name')}
            <input
              class="gh-input"
              name="milestone-title"
              required
              autocomplete="off"
              autocapitalize="off"
              aria-invalid={
                !!draft.title && (!validTitle(draft.title) || !!model.duplicate)
              }
              value={draft.title}
              onInput={(event) =>
                draft.change('title', event.currentTarget.value)
              }
            />
            <Show
              when={
                draft.title && (!validTitle(draft.title) || model.duplicate)
              }
            >
              <span class="gh-error">
                {t(
                  model.duplicate
                    ? 'milestones.duplicate'
                    : 'resourceLabels.nameHint',
                )}
              </span>
            </Show>
          </label>
          <div class="grid min-w-0 grid-cols-1 gap-3 min-[440px]:grid-cols-2">
            <label class="gh-field">
              {t('milestones.start')}
              <input
                type="date"
                name="milestone-start"
                class="gh-input"
                value={draft.start}
                max={draft.due || '9999-12-31'}
                aria-invalid={!draft.datesValid}
                onInput={(e) =>
                  draft.change(
                    'start',
                    e.currentTarget.value,
                    e.currentTarget.validity.badInput,
                  )
                }
              />
            </label>
            <label class="gh-field">
              {t('milestones.due')}
              <input
                type="date"
                name="milestone-due"
                class="gh-input"
                value={draft.due}
                min={draft.start || '0001-01-01'}
                max="9999-12-31"
                aria-invalid={!draft.datesValid}
                onInput={(e) =>
                  draft.change(
                    'due',
                    e.currentTarget.value,
                    e.currentTarget.validity.badInput,
                  )
                }
              />
            </label>
          </div>
          <Show when={!draft.datesValid}>
            <p class="gh-error" role="alert">
              {t('milestones.badDates')}
            </p>
          </Show>
          <Show when={draft.start || draft.due || !draft.datesValid}>
            <button
              type="button"
              class="gh-btn gh-btn-sm justify-self-start"
              data-milestone-clear
              onClick={draft.clearDates}
            >
              {t('milestones.clearDates')}
            </button>
          </Show>
          <label class="gh-field">
            {t('resourceLabels.description')}
            <textarea
              class="gh-input resize-y"
              rows={3}
              name="milestone-description"
              value={draft.description}
              onInput={(event) =>
                draft.change('description', event.currentTarget.value)
              }
            />
            <span class="gh-hint">{t('milestones.privateHint')}</span>
          </label>
        </>
      )}
    </Show>
  );
}
