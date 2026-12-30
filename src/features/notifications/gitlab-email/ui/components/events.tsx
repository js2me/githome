import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronDown } from '@/shared/lib/solid/icons';
import { GitLabEmailVM } from '../../model/vm';

export function CustomEvents() {
  const model = useViewModel(GitLabEmailVM);
  return (
    <>
      <Show when={model.report?.preferences.hasHidden}>
        <p class="gh-hint">{t('gitlabEmail.hidden')}</p>
      </Show>
      <div class="grid min-w-0 divide-y divide-border-subtle border-border-subtle border-y">
        <For
          each={model.groups}
          fallback={<p class="gh-hint py-3">{t('gitlabEmail.empty')}</p>}
        >
          {(group, index) => (
            <details
              class="group/section min-w-0"
              open={index() === 0}
              data-mail-group={group.key}
            >
              <summary class="flex cursor-pointer list-none items-center gap-2 py-3 font-semibold text-[13px] [&::-webkit-details-marker]:hidden">
                <ChevronDown
                  aria-hidden="true"
                  className="size-3.5 shrink-0 -rotate-90 text-fg-muted group-open/section:rotate-0"
                />
                {t(`gitlabEmail.${group.key}`)}
                {group.names.some((key) => key in model.events) && (
                  <span
                    class="size-1.5 shrink-0 rounded-full bg-[var(--glass-accent)]"
                    aria-label={t('approvalDefaults.unsaved')}
                  />
                )}
                <span class="gh-hint ms-auto tabular-nums">
                  {group.names.length}
                </span>
              </summary>
              <div class="grid gap-3 pb-4">
                <For each={group.names}>
                  {(key) => (
                    <label class="gh-field grid-cols-[minmax(0,1fr)_8.25rem] items-center gap-2 min-[500px]:grid-cols-[minmax(0,1fr)_10rem] min-[500px]:gap-4">
                      <span
                        classList={{
                          'text-[var(--glass-accent)]': key in model.events,
                        }}
                      >
                        {t(`gitlabEmail.event.${key}`)}
                      </span>
                      <select
                        class="gh-input px-2 text-[13px]"
                        name={key}
                        disabled={!model.editable}
                        value={model.selection(key)}
                        onChange={(event) =>
                          model.selectEvent(key, event.currentTarget.value)
                        }
                      >
                        <Show
                          when={model.report?.preferences.events[key] === null}
                        >
                          <option value="">
                            {t('management.serverDefault')}
                          </option>
                        </Show>
                        <option value="true">{t('gitlabEmail.on')}</option>
                        <option value="false">{t('gitlabEmail.off')}</option>
                      </select>
                    </label>
                  )}
                </For>
              </div>
            </details>
          )}
        </For>
      </div>
    </>
  );
}
