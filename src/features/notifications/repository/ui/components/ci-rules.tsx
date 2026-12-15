import { Pencil, Plus, TrashBin } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { RepositoryNotificationsVM } from '../../model/vm';
import { CiEditor } from './ci-editor';

const button =
  'glass-control inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 font-medium disabled:opacity-50';
export const CiRules = observer(
  ({ model }: { model: RepositoryNotificationsVM }) => {
    const item = model.subscription;
    if (!item) return null;
    return (
      <section className="glass-panel divide-y divide-border-default rounded-xl">
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h3 className="font-semibold">{t('notifications.ci')}</h3>
          <div className="flex flex-wrap gap-2">
            {([false, true] as const).map((job) => (
              <button
                key={String(job)}
                type="button"
                className={button}
                onClick={() => model.edit(job)}
                disabled={!!model.editor}
              >
                <Plus aria-hidden />
                {t(
                  job ? 'notifications.jobRule' : 'notifications.pipelineRule',
                )}
              </button>
            ))}
          </div>
        </header>
        {!item.rules.length && !model.editor && (
          <p className="p-4 text-fg-muted">{t('notifications.ciHelp')}</p>
        )}
        {item.rules.map((rule, index) =>
          model.editor?.index === index ? (
            <CiEditor key="edit" model={model} />
          ) : (
            <div key={rule.id} className="flex items-center gap-2 px-4 py-3">
              <div className="wrap-anywhere min-w-0 flex-1">
                <p className="font-medium">{model.describe(rule)}</p>
                <p className="mt-1 text-fg-muted text-xs">
                  {rule.events
                    .map((e) => t(`notifications.ci.${e}`))
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                className={button}
                disabled={!!model.editor}
                onClick={() => model.edit(!!rule.job, index)}
                aria-label={t('notifications.editRule', {
                  name: model.describe(rule),
                })}
              >
                <Pencil aria-hidden />
              </button>
              <button
                type="button"
                className={button}
                disabled={!!model.editor}
                onClick={() => model.remove(index)}
                aria-label={t('notifications.deleteRule', {
                  name: model.describe(rule),
                })}
              >
                <TrashBin aria-hidden />
              </button>
            </div>
          ),
        )}
        {model.editor?.index === -1 && <CiEditor model={model} />}
      </section>
    );
  },
);
