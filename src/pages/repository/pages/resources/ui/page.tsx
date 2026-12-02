import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message';
import { ProjectResourcePageVM } from '../model/page';
import { CommitDetail } from './commit-detail';
import { DeploymentDetail } from './deployment-detail';
import { JobDetail } from './job-detail';
import { UserDetail } from './user-detail';

export const ProjectResourcePage = withViewModel(
  ProjectResourcePageVM,
  ({ model }) => {
    const { target, resource, remote } = model;
    const error =
      !target ||
      remote.error ||
      resource.error ||
      (target.resource === 'user' && resource.isSuccess && !model.user);
    if (error)
      return (
        <div className="flex flex-wrap items-center gap-2">
          <StatusMessage error>{t('resources.loadError')}</StatusMessage>
          {(remote.error || resource.error) && (
            <button
              type="button"
              className="glass-control rounded-md px-3 py-1.5 text-sm"
              onClick={model.retry}
            >
              {t('common.retry')}
            </button>
          )}
        </div>
      );
    if (!resource.data)
      return <StatusMessage>{t('common.loading')}</StatusMessage>;
    return (
      <section className="min-w-0 space-y-4">
        {target?.resource === 'job' && <JobDetail model={model} />}
        {target?.resource === 'commit' && <CommitDetail model={model} />}
        {target?.resource === 'user' && <UserDetail model={model} />}
        {target?.resource === 'deployment' && (
          <DeploymentDetail model={model} />
        )}
      </section>
    );
  },
);
