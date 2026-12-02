import { ArrowUpRightFromSquare } from '@gravity-ui/icons';
import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import { EnvironmentPageVM } from '../model/environment-page';
import { DeploymentHistory } from './history/deployment-history';

const control =
  'glass-control inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm';

export const EnvironmentPage = withViewModel(EnvironmentPageVM, ({ model }) => {
  const { environment, historyTarget, externalUrl, environmentId } = model;
  const heading = environment.data?.name ?? t('environments.environment');
  const invalid =
    environmentId === null ||
    (environment.isSuccess &&
      (environment.data?.id !== environmentId || !environment.data.name));

  return (
    <section className="min-w-0" aria-labelledby="environment-heading">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2
          id="environment-heading"
          className="min-w-0 break-words font-semibold text-2xl"
        >
          {heading}
        </h2>
        {externalUrl && (
          <a
            className={control}
            href={externalUrl}
            target="_blank"
            rel="noreferrer"
          >
            {t('pipelines.viewEnvironmentApp')}
            <ArrowUpRightFromSquare className="size-3" aria-hidden />
          </a>
        )}
      </header>
      <h3 className="mb-3 font-semibold text-lg">
        {t('environments.history')}
      </h3>
      {(environment.isLoading ||
        (environment.isSuccess && !historyTarget && !invalid)) && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      {(invalid || environment.error) && (
        <StatusMessage error>{t('environments.loadError')}</StatusMessage>
      )}
      {historyTarget && (
        <DeploymentHistory
          key={`${historyTarget.connection.id}:${historyTarget.projectId}:${historyTarget.environmentId}`}
          target={historyTarget}
          workspace={model.globals}
        />
      )}
    </section>
  );
});
