import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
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
  return (
    <>
      {(routes.repository.isOpened || routes.repository.hasOpenedChildren) &&
        !!model.projectIdParam &&
        !model.isMergeRequestDetailOpen && (
          <WorkbenchProjectSidebar
            sections={[
              {
                label: t('workbench.overview'),
                icon: BookOpen,
                current:
                  routes.repository.isOpened &&
                  !routes.repository.hasOpenedChildren,
                href: model.sectionHref(routes.repository),
                open: model.openRepository,
              },
              {
                label: t('common.files'),
                icon: Code,
                current: routes.files.isOpened,
                href: model.sectionHref(routes.files),
                open: model.openFiles,
              },
              {
                label: t('versions.title'),
                icon: Tag,
                current: routes.versions.isOpened,
                href: model.sectionHref(routes.versions),
                open: model.openVersions,
              },
              {
                label: t('common.mergeRequests'),
                icon: CodePullRequest,
                count: model.openMergeRequestCount,
                current: routes.mergeRequests.isOpened,
                href: model.sectionHref(routes.mergeRequests),
                open: model.openMergeRequests,
              },
              {
                label: t('issues.title'),
                icon: CircleExclamation,
                current: routes.issues.isOpened || routes.issue.isOpened,
                href: model.sectionHref(routes.issues),
                open: model.openIssues,
              },
              {
                label: t('pipelines.pipelines'),
                icon: Timeline,
                current: routes.pipelines.isOpened,
                href: model.sectionHref(routes.pipelines),
                open: model.openPipelines,
              },
              {
                label: t('environments.title'),
                icon: Layers,
                current:
                  routes.environments.isOpened || routes.environment.isOpened,
                href: model.sectionHref(routes.environments),
                open: model.openEnvironments,
              },
              {
                label: t('team.title'),
                icon: Persons,
                current: routes.team.isOpened,
                href: model.sectionHref(routes.team),
                open: model.openTeam,
              },
              {
                label: t('analytics.analytics'),
                icon: ChartLine,
                current: routes.analytics.isOpened,
                href: model.sectionHref(routes.analytics),
                open: model.openAnalytics,
              },
              {
                label: t('settings.title'),
                icon: Gear,
                current: routes.projectSettings.isOpened,
                href: model.sectionHref(routes.projectSettings),
                open: model.openProjectSettings,
              },
            ]}
          />
        )}
    </>
  );
};
