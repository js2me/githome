import { useViewModel } from 'mobx-view-model-solid';
import {
  BookOpen,
  ChartLine,
  CircleExclamation,
  Code,
  CodePullRequest,
  Gear,
  Layers,
  Persons,
  Tag,
  Timeline,
} from '@/shared/lib/solid/icons';
import { WorkbenchProjectSidebar } from '@/shared/ui/workbench/ui/components/project-sidebar';
import type { LayoutVM } from '../../../model/vm';
export const ProjectSections = () => {
  const model = useViewModel<LayoutVM>();
  const { routes } = model.globals;
  const sections = [
    ['repository', 'workbench.overview', BookOpen, model.openRepository],
    ['files', 'common.files', Code, model.openFiles],
    ['versions', 'versions.title', Tag, model.openVersions],
    [
      'mergeRequests',
      'common.mergeRequests',
      CodePullRequest,
      model.openMergeRequests,
    ],
    ['issues', 'issues.title', CircleExclamation, model.openIssues],
    ['pipelines', 'pipelines.pipelines', Timeline, model.openPipelines],
    ['environments', 'environments.title', Layers, model.openEnvironments],
    ['team', 'team.title', Persons, model.openTeam],
    ['analytics', 'analytics.analytics', ChartLine, model.openAnalytics],
    ['projectSettings', 'settings.title', Gear, model.openProjectSettings],
  ] as const;
  return (
    <>
      {(routes.repository.isOpened || routes.repository.hasOpenedChildren) &&
        !!model.projectIdParam &&
        !model.isMergeRequestDetailOpen && (
          <WorkbenchProjectSidebar
            sections={sections}
            isCurrent={(id) => {
              if (id === 'repository')
                return (
                  routes.repository.isOpened &&
                  !routes.repository.hasOpenedChildren
                );
              if (id === 'issues')
                return routes.issues.isOpened || routes.issue.isOpened;
              if (id === 'environments')
                return (
                  routes.environments.isOpened || routes.environment.isOpened
                );
              return routes[id].isOpened;
            }}
            hrefFor={(id) => model.sectionHref(routes[id])}
            countFor={(id) =>
              id === 'mergeRequests' ? model.openMergeRequestCount : undefined
            }
          />
        )}
    </>
  );
};
