import { Code, CodePullRequest } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { GithubRepositoryModel } from '../../../../model/github/repository';

export const GithubRepositoryNavigation = observer(
  ({ model }: { model: GithubRepositoryModel }) => {
    const repository = model.scope?.repository;
    if (!repository) return null;
    const [owner, repo] = repository.split('/');
    const sections = [
      {
        id: 'pulls',
        label: t('forge.pullRequests'),
        icon: CodePullRequest,
        current: !model.isFiles,
      },
      {
        id: 'files',
        label: t('common.files'),
        icon: Code,
        current: model.isFiles,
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
        <nav
          className="workbench-sections"
          aria-label={t('repository.projectSections')}
        >
          {sections.map(({ id, label, icon: Icon, current }) => (
            <button
              type="button"
              key={id}
              aria-current={current ? 'page' : undefined}
              onClick={() => model.setView(id)}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </nav>
      </>
    );
  },
);
