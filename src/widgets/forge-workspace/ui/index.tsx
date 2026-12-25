import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, type JSX, Show } from 'solid-js';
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
  content: JSX.Element;
  command?: JSX.Element;
  navigation?: JSX.Element;
  onHome?: () => void;
}
export const ForgeWorkspace = withPropsViewModel(
  ForgeWorkspaceVM,
  (props: {
    model: ForgeWorkspaceVM;
    session: ForgeSession;
    render: (regions: ForgeWorkspaceRegions) => JSX.Element;
  }) => {
    const model = props.model;
    // Switching between PRs must only replace the review, keeping the focused tab mounted.
    const hasDetails = createMemo(() => model.number !== null);
    const github = () => Boolean(model.payload.session.github);
    const browse = (
      <>
        {github() && !model.repository ? (
          <GithubDashboard model={model.githubNavigation} />
        ) : (
          <section
            class={`mx-auto grid w-full min-w-0 gap-4 p-4 sm:p-6 ${github() ? '!p-0 max-w-page' : 'max-w-4xl'}`}
          >
            {model.repository && !github() && (
              <button
                class="glass-control w-fit rounded-lg px-3 py-2 text-sm"
                type="button"
                onClick={model.goBack}
                disabled={model.createComment.isPending}
              >
                {t('forge.back')}
              </button>
            )}
            {hasDetails() ? (
              <ForgeRequestDetails model={model} />
            ) : model.repository && github() ? (
              <GithubRepository model={model.githubRepository} />
            ) : model.repository ? (
              <>
                <h1 class="break-words font-bold text-xl">
                  {model.repository}
                </h1>
                <h2 class="font-semibold">{t('forge.openPullRequests')}</h2>
                <ForgeQueryStatus query={model.pullRequests} />
                {model.pullRequests.data?.pages.every(
                  (page) => page.items.length === 0,
                ) &&
                  !model.pullRequests.hasNextPage && (
                    <p>{t('forge.noPullRequests')}</p>
                  )}
                <ul class="grid gap-2">
                  {model.pullRequests.data?.pages
                    .flatMap((page) => page.items)
                    .map((request) => (
                      <li>
                        <button
                          class={rowClass}
                          type="button"
                          onClick={() => model.openPullRequest(request.number)}
                        >
                          #{request.number} {request.title}
                        </button>
                      </li>
                    ))}
                </ul>
                <ForgeLoadMore query={model.pullRequests} />
              </>
            ) : (
              <>
                <header class="flex flex-wrap items-center gap-3">
                  <h1 class="font-bold text-xl">{t('forge.repositories')}</h1>
                  <div class="min-w-0 max-w-56">
                    <AccountSwitcher />
                  </div>
                </header>
                <ForgeQueryStatus query={model.repositories} />
                {model.repositories.data?.pages.every(
                  (page) => page.items.length === 0,
                ) &&
                  !model.repositories.hasNextPage && (
                    <p>{t('forge.noRepositories')}</p>
                  )}
                <ul class="grid gap-2">
                  {model.repositories.data?.pages
                    .flatMap((page) => page.items)
                    .map((item) => (
                      <li>
                        <button
                          class={rowClass}
                          type="button"
                          onClick={() => model.openRepository(item)}
                        >
                          {item.path}
                        </button>
                      </li>
                    ))}
                </ul>
                <ForgeLoadMore query={model.repositories} />
              </>
            )}
          </section>
        )}
      </>
    );
    const repository = model.githubRepository;
    return (
      <>
        {github()
          ? props.render({
              command: <GithubPullNavigation model={model.githubNavigation} />,
              navigation: (
                <>
                  {model.repository && !hasDetails() && (
                    <GithubRepositoryNavigation model={repository} />
                  )}
                </>
              ),
              onHome: model.githubNavigation.openHome,
              content: (
                <Show
                  when={repository.isFiles && repository.scope}
                  keyed
                  fallback={
                    <Show
                      when={
                        hasDetails() && `${model.repository}#${model.number}`
                      }
                      keyed
                      fallback={browse}
                    >
                      <GithubReviewWorkspace model={model} />
                    </Show>
                  }
                >
                  {(files) => (
                    <FilesPage
                      github={{
                        session: files.session,
                        repository: files.repository,
                      }}
                    />
                  )}
                </Show>
              ),
            })
          : props.render({ content: browse })}
      </>
    );
  },
);
