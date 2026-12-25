import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Code, CodePullRequest } from '@/shared/lib/solid/icons';
import { WorkbenchProjectSidebar } from '@/shared/ui/workbench/ui/components/project-sidebar';
import type { GithubRepositoryModel } from '../../../../model/github/repository';
export const GithubRepositoryNavigation = ({
  model,
}: {
  model: GithubRepositoryModel;
}) => {
  const sections = [
    [
      'pulls',
      'forge.pullRequests',
      CodePullRequest,
      () => model.setView('pulls'),
    ],
    ['files', 'common.files', Code, () => model.setView('files')],
  ] as const;
  return (
    <Show when={model.scope?.repository} keyed>
      {(repository) => {
        const [owner, repo] = repository.split('/');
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
            <WorkbenchProjectSidebar
              sections={sections}
              isCurrent={(id) => model.isFiles === (id === 'files')}
              hrefFor={(id) =>
                model.parent.resourceHref(
                  repository,
                  null,
                  id === 'files' ? 'files' : undefined,
                )
              }
            />
          </>
        );
      }}
    </Show>
  );
};
