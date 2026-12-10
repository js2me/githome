import { Code, CodePullRequest } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { HomeProjectExplorer } from '@/shared/ui/home-dashboard/ui/components/project-explorer';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import type { GithubNavigation } from '../../../../model/github/navigation/inbox';

const avatarClass = 'size-6 shrink-0 rounded-md object-cover';

export const GithubRepositories = observer(
  ({ model }: { model: GithubNavigation }) => {
    const { repositories } = model.parent;
    const tabs = [
      {
        id: 'all',
        label: `${t('forge.repositories')} · ${model.loadedRepositories.length}`,
      },
      ...(model.account.data?.username
        ? [
            {
              id: 'personal',
              label: `${t('home.personal')} · ${model.personalRepositories.length}`,
            },
          ]
        : []),
    ];
    return (
      <HomeProjectExplorer
        title={t('forge.repositories')}
        categoryLabel={t('home.projectCategory')}
        category={model.repositoryCategory}
        tabs={tabs}
        onCategoryChange={model.setRepositoryCategory}
        filterLabel={t('forge.filterRepositories')}
        filter={model.repositoryFilter}
        onFilterChange={model.setRepositoryFilter}
        loading={repositories.isLoading}
        loadingMore={repositories.isFetchingNextPage}
        error={
          repositories.error && (
            <>
              {repositories.error.message}{' '}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() =>
                  void (repositories.isFetchNextPageError
                    ? repositories.fetchNextPage()
                    : repositories.refetch())
                }
              >
                {t('common.retry')}
              </button>
            </>
          )
        }
        empty={
          repositories.isSuccess &&
          !repositories.hasNextPage &&
          model.loadedRepositories.length === 0
            ? t('forge.noRepositories')
            : undefined
        }
        noMatches={t('forge.noMatchingRepositories')}
        showList={
          model.loadedRepositories.length > 0 || repositories.hasNextPage
        }
        canLoadMore={
          repositories.hasNextPage &&
          !repositories.isFetching &&
          !repositories.error
        }
        loadMore={() => void repositories.fetchNextPage()}
        projects={model.visibleRepositories.map(
          ({ id, name, path, numericId }) => ({
            id,
            name,
            path,
            href: model.parent.resourceHref(id, null),
            open: () => model.parent.openGithubResource(id, null),
            avatar:
              numericId == null ? (
                <GitlabAvatar
                  className={avatarClass}
                  avatarUrl={null}
                  name={name}
                />
              ) : (
                <ProjectAvatar
                  className={avatarClass}
                  id={numericId}
                  name={name}
                />
              ),
            actions: [
              {
                label: t('forge.pullRequestsFor', { repository: path }),
                icon: <CodePullRequest className="size-4" aria-hidden />,
                href: model.parent.resourceHref(id, null),
                open: () => model.parent.openGithubResource(id, null),
              },
              {
                label: t('forge.filesFor', { repository: path }),
                icon: <Code className="size-4" aria-hidden />,
                href: model.parent.resourceHref(id, null, 'files'),
                open: () => model.parent.openGithubResource(id, null, 'files'),
              },
            ],
          }),
        )}
      />
    );
  },
);
