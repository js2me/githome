import { withViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ArrowUpRightFromSquare } from '@/shared/lib/solid/icons';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { EnvironmentPageVM } from '../model/vm';
import { DeploymentHistory } from './components/history/deployment-history';

const control =
  'glass-control inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm';
export const EnvironmentPage = withViewModel(EnvironmentPageVM, ({ model }) => {
  const heading = derived(
    () => model.environment.data?.name ?? t('environments.environment'),
  );
  const invalid = derived(
    () =>
      model.environmentId === null ||
      (model.environment.isSuccess &&
        (model.environment.data?.id !== model.environmentId ||
          !model.environment.data.name)),
  );
  return (
    <section class="min-w-0" aria-labelledby="environment-heading">
      <header class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2
          id="environment-heading"
          class="min-w-0 break-words font-semibold text-2xl"
        >
          {heading.value}
        </h2>
        {model.externalUrl && (
          <a
            class={control}
            href={model.externalUrl}
            target="_blank"
            rel="noreferrer"
          >
            {t('pipelines.viewEnvironmentApp')}
            <ArrowUpRightFromSquare className="size-3" aria-hidden="true" />
          </a>
        )}
      </header>
      <h3 class="mb-3 font-semibold text-lg">{t('environments.history')}</h3>
      {(model.environment.isLoading ||
        (model.environment.isSuccess &&
          !model.historyTarget &&
          !invalid.value)) && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      {(invalid.value || model.environment.error) && (
        <StatusMessage error>{t('environments.loadError')}</StatusMessage>
      )}
      {model.historyTarget && (
        <For
          each={[
            `${model.historyTarget.connection.id}:${model.historyTarget.projectId}:${model.historyTarget.environmentId}`,
          ]}
        >
          {() => (
            <DeploymentHistory
              target={model.historyTarget!}
              workspace={model.globals}
            />
          )}
        </For>
      )}
    </section>
  );
});
