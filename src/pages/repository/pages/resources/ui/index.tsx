import { withViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { ProjectResourcePageVM } from '../model/vm';
import { CommitDetail } from './components/commit-detail';
import { DeploymentDetail } from './components/deployment-detail';
import { JobDetail } from './components/job-detail';
export const ProjectResourcePage = withViewModel(
  ProjectResourcePageVM,
  ({ model }) => {
    const error = derived(
      () => !model.target || model.remote.error || model.resource.error,
    );
    return (
      <>
        {(() => {
          if (error.value)
            return (
              <div class="flex flex-wrap items-center gap-2">
                <StatusMessage error>{t('resources.loadError')}</StatusMessage>
                {(model.remote.error || model.resource.error) && (
                  <button
                    type="button"
                    class="glass-control rounded-md px-3 py-1.5 text-sm"
                    onClick={model.retry}
                  >
                    {t('common.retry')}
                  </button>
                )}
              </div>
            );
          if (!model.resource.data)
            return <StatusMessage>{t('common.loading')}</StatusMessage>;
          return (
            <section class="min-w-0 space-y-4">
              {model.target?.resource === 'job' && <JobDetail model={model} />}
              {model.target?.resource === 'commit' && (
                <CommitDetail model={model} />
              )}
              {model.target?.resource === 'deployment' && (
                <DeploymentDetail model={model} />
              )}
            </section>
          );
        })()}
      </>
    );
  },
);
