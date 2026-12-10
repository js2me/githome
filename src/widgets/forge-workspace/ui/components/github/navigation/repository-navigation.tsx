import { Code, CodePullRequest } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { WorkbenchProjectSidebar } from '@/shared/ui/workbench/ui/components/project-sidebar';
import type { GithubRepositoryModel } from '../../../../model/github/repository';

export const GithubRepositoryNavigation = observer(
  ({ model }: { model: GithubRepositoryModel }) => {
    const repository = model.scope?.repository;
    if (!repository) return null;
    const [owner, repo] = repository.split('/');
    const sections = [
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
    ] as const;
    return (
      <>
        <nav
          className="workbench-breadcrumbs"
          aria-label={t('navigation.projectPath')}
        >
          <span className="truncate rounded-md px-1.5 py-1">{owner}</span>
          <span aria-hidden>/</span>
          <span className="truncate rounded-md px-1.5 py-1" aria-current="page">
            {repo}
          </span>
        </nav>
        <WorkbenchProjectSidebar sections={sections} />
      </>
    );
  },
);
