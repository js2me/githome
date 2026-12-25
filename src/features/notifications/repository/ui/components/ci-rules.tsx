import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Pencil, Plus, TrashBin } from '@/shared/lib/solid/icons';
import type { RepositoryNotificationsVM } from '../../model/vm';
import { CiEditor } from './ci-editor';

const jobModes = [false, true] as const;

const button =
  'glass-control inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 font-medium disabled:opacity-50';
export const CiRules = () => {
  const model = useViewModel<RepositoryNotificationsVM>();

  return (
    <>
      {model.subscription && (
        <section class="glass-panel divide-y divide-border-default rounded-xl">
          <header class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <h3 class="font-semibold">{t('notifications.ci')}</h3>
            <div class="flex flex-wrap gap-2">
              <For each={jobModes}>
                {(job) => (
                  <button
                    type="button"
                    class={button}
                    onClick={() => model.edit(job)}
                    disabled={!!model.editor}
                  >
                    <Plus aria-hidden="true" />
                    {t(
                      job
                        ? 'notifications.jobRule'
                        : 'notifications.pipelineRule',
                    )}
                  </button>
                )}
              </For>
            </div>
          </header>
          {!model.subscription.rules.length && !model.editor && (
            <p class="p-4 text-fg-muted">{t('notifications.ciHelp')}</p>
          )}
          {model.subscription.rules.map((rule, index) =>
            model.editor?.index === index ? (
              <CiEditor />
            ) : (
              <div class="flex items-center gap-2 px-4 py-3">
                <div class="wrap-anywhere min-w-0 flex-1">
                  <p class="font-medium">{model.describe(rule)}</p>
                  <p class="mt-1 text-fg-muted text-xs">
                    {rule.events
                      .map((e) => t(`notifications.ci.${e}`))
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  class={button}
                  disabled={!!model.editor}
                  onClick={() => model.edit(!!rule.job, index)}
                  aria-label={t('notifications.editRule', {
                    name: model.describe(rule),
                  })}
                >
                  <Pencil aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class={button}
                  disabled={!!model.editor}
                  onClick={() => model.remove(index)}
                  aria-label={t('notifications.deleteRule', {
                    name: model.describe(rule),
                  })}
                >
                  <TrashBin aria-hidden="true" />
                </button>
              </div>
            ),
          )}
          {model.editor?.index === -1 && <CiEditor />}
        </section>
      )}
    </>
  );
};
