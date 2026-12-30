import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, For, Show } from 'solid-js';
import {
  allowedLevels,
  featureField,
} from '@/shared/api/gitlab/endpoints/projects/edits/features';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';

export function FeatureAccess() {
  const model = useViewModel(ResourceVM);
  const draft = model.featureDraft!;
  return (
    <Show when={draft.groups.length}>
      <div class="grid min-w-0 gap-2" data-resource-features>
        <p class="gh-hint">{t('featureAccess.readme')}</p>
        <Show when={draft.needsAdjustment.length}>
          <div
            class="grid justify-items-start gap-2 rounded-lg bg-canvas-muted p-3"
            role="alert"
          >
            <span class="gh-error">{t('featureAccess.incompatible')}</span>
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              data-match-repository
              onClick={draft.matchRepository}
            >
              {t('featureAccess.match', {
                features: draft.needsAdjustment
                  .map((feature) => t(`featureAccess.${feature}`))
                  .join(', '),
              })}
            </button>
          </div>
        </Show>
        {draft.invalidPages && (
          <p role="alert" class="gh-error">
            {t('featureAccess.pagesHint')}
          </p>
        )}
        <For each={draft.groups}>
          {(group, index) => {
            let section!: HTMLDetailsElement;
            const invalid = () =>
              (group.key === 'development' && !!draft.needsAdjustment.length) ||
              (group.key === 'delivery' && draft.invalidPages);
            const count = () =>
              group.features.filter(
                (key) =>
                  draft.levels[featureField(key)] !==
                  draft.initial[featureField(key)],
              ).length;
            createEffect(() => {
              if (invalid()) section.open = true;
            });
            return (
              <details
                ref={section}
                open={index() === 0}
                class="min-w-0 border-border-subtle border-b pb-1"
                data-feature-section={group.key}
              >
                <summary class="cursor-pointer py-2 font-semibold text-[13px]">
                  {t(`featureAccess.${group.key}`)}
                  {!!count() && (
                    <span class="ms-2 rounded-md bg-[var(--glass-selected)] px-1.5 text-[var(--glass-accent)] text-xs">
                      {count()}
                    </span>
                  )}
                </summary>
                <div class="grid min-w-0 gap-2 py-2">
                  <For each={group.features}>
                    {(feature) => {
                      const name = featureField(feature);
                      const current = () => draft.levels[name];
                      const allowed = () =>
                        allowedLevels(feature, draft.visibility);
                      const conflict = () =>
                        feature === 'pages'
                          ? draft.invalidPages
                          : draft.needsAdjustment.some(
                              (key) => key === feature,
                            );
                      return (
                        <label
                          class="gh-field resource-feature-level"
                          data-edited={
                            current() !== draft.initial[name] || undefined
                          }
                        >
                          <span>{t(`featureAccess.${feature}`)}</span>
                          <select
                            class="gh-input"
                            name={name}
                            value={current() ?? ''}
                            aria-invalid={conflict() || undefined}
                            onChange={(event) =>
                              draft.set(feature, event.currentTarget.value)
                            }
                          >
                            <For
                              each={
                                [
                                  'disabled',
                                  'private',
                                  'enabled',
                                  'public',
                                ] as const
                              }
                            >
                              {(level) => (
                                <option
                                  value={level}
                                  hidden={
                                    !allowed().includes(level) &&
                                    current() !== level
                                  }
                                  disabled={!allowed().includes(level)}
                                >
                                  {t(`featureAccess.${level}`)}
                                </option>
                              )}
                            </For>
                          </select>
                        </label>
                      );
                    }}
                  </For>
                </div>
              </details>
            );
          }}
        </For>
      </div>
    </Show>
  );
}
