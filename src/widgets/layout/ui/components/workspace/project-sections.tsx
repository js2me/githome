import { useViewModel } from 'mobx-view-model-solid';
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
            sections={model.projectSections}
            isCurrent={(id) => model.currentProjectSection?.[0] === id}
            hrefFor={(id) => model.sectionHref(routes[id])}
            countFor={(id) =>
              id === 'mergeRequests' ? model.openMergeRequestCount : undefined
            }
          />
        )}
    </>
  );
};
