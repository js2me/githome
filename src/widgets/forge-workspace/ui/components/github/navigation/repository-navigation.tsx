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
              sections={[
                {
                  label: t('forge.pullRequests'),
                  icon: CodePullRequest,
                  current: !model.isFiles,
                  href: model.parent.resourceHref(repository, null),
                  open: () => model.setView('pulls'),
                },
                {
                  label: t('common.files'),
                  icon: Code,
                  current: model.isFiles,
                  href: model.parent.resourceHref(repository, null, 'files'),
                  open: () => model.setView('files'),
                },
              ]}
            />
          </>
        );
      }}
    </Show>
  );
};
