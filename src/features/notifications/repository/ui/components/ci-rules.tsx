import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Pencil, Plus, TrashBin } from '@/shared/lib/solid/icons';
import type { RepositoryNotificationsVM } from '../../model/vm';
import { CiEditor } from './ci-editor';

const button =
  'glass-control inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 font-medium disabled:opacity-50';
export const CiRules = ({ model }: { model: RepositoryNotificationsVM }) => {
  const item = derived(() => model.subscription);
  return (
    <>
      {(() => {
        if (!item.value) return null;
        return (
          <section class="glass-panel divide-y divide-border-default rounded-xl">
            <header class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <h3 class="font-semibold">{t('notifications.ci')}</h3>
              <div class="flex flex-wrap gap-2">
                {([false, true] as const).map((job) => (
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
                ))}
              </div>
            </header>
            {!item.value.rules.length && !model.editor && (
              <p class="p-4 text-fg-muted">{t('notifications.ciHelp')}</p>
            )}
            {item.value.rules.map((rule, index) =>
              model.editor?.index === index ? (
                <CiEditor model={model} />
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
            {model.editor?.index === -1 && <CiEditor model={model} />}
          </section>
        );
      })()}
    </>
  );
};
