import { useViewModel } from 'mobx-view-model-solid';
import { AnalyticsDashboard } from '@/widgets/analytics/ui';
import { RepositoryPageVM } from '../../../model/vm';
export const AnalyticsPage = () => {
  const model = useViewModel(RepositoryPageVM);
  return (
    <AnalyticsDashboard
      scope={
        model.projectId === null
          ? null
          : {
              kind: 'repository',
              projectId: model.projectId,
              defaultBranch: model.project?.default_branch?.trim() || null,
            }
      }
      project={model.project}
    />
  );
};
