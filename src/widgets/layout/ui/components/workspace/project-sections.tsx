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
  return (
    <>
      {(() => {
        if (
          !model.globals.routes.repository.isOpened &&
          !model.globals.routes.repository.hasOpenedChildren
        )
          return null;
        if (!model.projectIdParam || model.isMergeRequestDetailOpen)
          return null;
        const sections = [
          {
            label: t('workbench.overview'),
            icon: BookOpen,
            current:
              model.globals.routes.repository.isOpened &&
              !model.globals.routes.repository.hasOpenedChildren,
            href: model.sectionHref(model.globals.routes.repository),
            open: model.openRepository,
          },
          {
            label: t('common.files'),
            icon: Code,
            current: model.globals.routes.files.isOpened,
            href: model.sectionHref(model.globals.routes.files),
            open: model.openFiles,
          },
          {
            label: t('versions.title'),
            icon: Tag,
            current: model.globals.routes.versions.isOpened,
            href: model.sectionHref(model.globals.routes.versions),
            open: model.openVersions,
          },
          {
            label: t('common.mergeRequests'),
            icon: CodePullRequest,
            count: model.openMergeRequestCount,
            current: model.globals.routes.mergeRequests.isOpened,
            href: model.sectionHref(model.globals.routes.mergeRequests),
            open: model.openMergeRequests,
          },
          {
            label: t('issues.title'),
            icon: CircleExclamation,
            current:
              model.globals.routes.issues.isOpened ||
              model.globals.routes.issue.isOpened,
            href: model.sectionHref(model.globals.routes.issues),
            open: model.openIssues,
          },
          {
            label: t('pipelines.pipelines'),
            icon: Timeline,
            current: model.globals.routes.pipelines.isOpened,
            href: model.sectionHref(model.globals.routes.pipelines),
            open: model.openPipelines,
          },
          {
            label: t('environments.title'),
            icon: Layers,
            current:
              model.globals.routes.environments.isOpened ||
              model.globals.routes.environment.isOpened,
            href: model.sectionHref(model.globals.routes.environments),
            open: model.openEnvironments,
          },
          {
            label: t('team.title'),
            icon: Persons,
            current: model.globals.routes.team.isOpened,
            href: model.sectionHref(model.globals.routes.team),
            open: model.openTeam,
          },
          {
            label: t('analytics.analytics'),
            icon: ChartLine,
            current: model.globals.routes.analytics.isOpened,
            href: model.sectionHref(model.globals.routes.analytics),
            open: model.openAnalytics,
          },
          {
            label: t('settings.title'),
            icon: Gear,
            current: model.globals.routes.projectSettings.isOpened,
            href: model.sectionHref(model.globals.routes.projectSettings),
            open: model.openProjectSettings,
          },
        ];
        return <WorkbenchProjectSidebar sections={sections} />;
      })()}
    </>
  );
};
