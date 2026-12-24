import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Code, CodePullRequest } from '@/shared/lib/solid/icons';
import { WorkbenchProjectSidebar } from '@/shared/ui/workbench/ui/components/project-sidebar';
import type { GithubRepositoryModel } from '../../../../model/github/repository';
export const GithubRepositoryNavigation = ({
  model,
}: {
  model: GithubRepositoryModel;
}) => {
  const repository = derived(() => model.scope?.repository);
  return (
    <>
      {(() => {
        if (!repository.value) return null;
        const [owner, repo] = repository.value.split('/');
        const sections = [
          {
            label: t('forge.pullRequests'),
            icon: CodePullRequest,
            current: !model.isFiles,
            href: model.parent.resourceHref(repository.value, null),
            open: () => model.setView('pulls'),
          },
          {
            label: t('common.files'),
            icon: Code,
            current: model.isFiles,
            href: model.parent.resourceHref(repository.value, null, 'files'),
            open: () => model.setView('files'),
          },
        ] as const;
        return (
          <>
            <nav
              class="workbench-breadcrumbs"
              aria-label={t('navigation.projectPath')}
            >
              <span class="truncate rounded-md px-1.5 py-1">{owner}</span>
              <span aria-hidden="true">/</span>
              <span class="truncate rounded-md px-1.5 py-1" aria-current="page">
                {repo}
              </span>
            </nav>
            <WorkbenchProjectSidebar sections={sections} />
          </>
        );
      })()}
    </>
  );
};
