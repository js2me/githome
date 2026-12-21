import { observer } from 'mobx-react-lite';
import { useViewModel } from 'mobx-view-model-react';
import { AnalyticsDashboard } from '@/widgets/analytics/ui';
import { RepositoryPageVM } from '../../../model/vm';

export const AnalyticsPage = observer(() => {
  const model = useViewModel(RepositoryPageVM);
  const { projectId, project } = model;

  return (
    <AnalyticsDashboard
      scope={
        projectId === null
          ? null
          : {
              kind: 'repository',
              projectId,
              defaultBranch: project?.default_branch?.trim() || null,
            }
      }
      project={project}
    />
  );
});
