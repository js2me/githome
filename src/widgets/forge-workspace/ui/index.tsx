import { withPropsViewModel } from 'mobx-view-model-react';
import type { ReactNode } from 'react';
import { AccountSwitcher } from '@/features/workspace-navigation/ui';
import { FilesPage } from '@/pages/repository/ui/components/routes/files-page';
import type { ForgeSession } from '@/shared/api/forge/adapter';
import { t } from '@/shared/lib/i18n';
import { ForgeWorkspaceVM } from '../model/vm';
import { GithubDashboard } from './components/github/home/dashboard';
import { GithubPullNavigation } from './components/github/navigation/pull-navigation';
import { GithubRepositoryNavigation } from './components/github/navigation/repository-navigation';
import { GithubRepository } from './components/github/repository';
import { GithubReviewWorkspace } from './components/github/workspace/review';
import { ForgeLoadMore } from './components/load-more';
import { ForgeQueryStatus } from './components/query-status';
import { ForgeRequestDetails } from './components/request-details';

const rowClass =
  'glass-control block w-full min-w-0 break-words rounded-lg px-3 py-2 text-left hover:bg-[var(--glass-hover)]';

export interface ForgeWorkspaceRegions {
  content: ReactNode;
  command?: ReactNode;
  navigation?: ReactNode;
  onHome?: () => void;
}

export const ForgeWorkspace = withPropsViewModel(
  ForgeWorkspaceVM,
  ({
    model,
    render,
  }: {
    model: ForgeWorkspaceVM;
    session: ForgeSession;
    render: (regions: ForgeWorkspaceRegions) => ReactNode;
  }) => {
    const { repository, number, repositories, pullRequests } = model;
    const hasDetails = number !== null;
    const github = Boolean(model.payload.session.github);
    const browse =
      github && !repository ? (
        <GithubDashboard model={model.githubNavigation} />
      ) : (
        <section
          className={`mx-auto grid w-full min-w-0 gap-4 p-4 sm:p-6 ${github ? '!p-0 max-w-page' : 'max-w-4xl'}`}
        >
          {repository && !github && (
            <button
              className="glass-control w-fit rounded-lg px-3 py-2 text-sm"
              type="button"
              onClick={model.goBack}
              disabled={model.createComment.isPending}
            >
              {t('forge.back')}
            </button>
          )}
          {hasDetails ? (
            <ForgeRequestDetails model={model} />
          ) : repository && github ? (
            <GithubRepository model={model.githubRepository} />
          ) : repository ? (
            <>
              <h1 className="break-words font-bold text-xl">{repository}</h1>
              <h2 className="font-semibold">{t('forge.openPullRequests')}</h2>
              <ForgeQueryStatus query={pullRequests} />
              {pullRequests.data?.pages.every(
                (page) => page.items.length === 0,
              ) &&
                !pullRequests.hasNextPage && <p>{t('forge.noPullRequests')}</p>}
              <ul className="grid gap-2">
                {pullRequests.data?.pages
                  .flatMap((page) => page.items)
                  .map((request) => (
                    <li key={request.number}>
                      <button
                        className={rowClass}
                        type="button"
                        onClick={() => model.openPullRequest(request.number)}
                      >
                        #{request.number} {request.title}
                      </button>
                    </li>
                  ))}
              </ul>
              <ForgeLoadMore query={pullRequests} />
            </>
          ) : (
            <>
              <header className="flex flex-wrap items-center gap-3">
                <h1 className="font-bold text-xl">{t('forge.repositories')}</h1>
                <div className="min-w-0 max-w-56">
                  <AccountSwitcher />
                </div>
              </header>
              <ForgeQueryStatus query={repositories} />
              {repositories.data?.pages.every(
                (page) => page.items.length === 0,
              ) &&
                !repositories.hasNextPage && <p>{t('forge.noRepositories')}</p>}
              <ul className="grid gap-2">
                {repositories.data?.pages
                  .flatMap((page) => page.items)
                  .map((item) => (
                    <li key={item.id}>
                      <button
                        className={rowClass}
                        type="button"
                        onClick={() => model.openRepository(item)}
                      >
                        {item.path}
                      </button>
                    </li>
                  ))}
              </ul>
              <ForgeLoadMore query={repositories} />
            </>
          )}
        </section>
      );
    if (!github) return render({ content: browse });
    const files = model.githubRepository.isFiles
      ? model.githubRepository.scope
      : null;
    return render({
      command: <GithubPullNavigation model={model.githubNavigation} />,
      navigation: repository && !hasDetails && (
        <GithubRepositoryNavigation model={model.githubRepository} />
      ),
      onHome: model.githubNavigation.openHome,
      content: files ? (
        <FilesPage
          key={files.repository}
          github={{ session: files.session, repository: files.repository }}
        />
      ) : hasDetails ? (
        <GithubReviewWorkspace key={`${repository}#${number}`} model={model} />
      ) : (
        browse
      ),
    });
  },
);
