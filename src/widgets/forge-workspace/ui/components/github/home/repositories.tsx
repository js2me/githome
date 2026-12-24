import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Code, CodePullRequest } from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { HomeProjectExplorer } from '@/shared/ui/home-dashboard/ui/components/project-explorer';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import type { GithubNavigation } from '../../../../model/github/navigation/inbox';

const avatarClass = 'size-6 shrink-0 rounded-md object-cover';
export const GithubRepositories = ({ model }: { model: GithubNavigation }) => {
  const tabs = derived(() => [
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
  ]);
  return (
    <HomeProjectExplorer
      title={t('forge.repositories')}
      categoryLabel={t('home.projectCategory')}
      category={model.repositoryCategory}
      tabs={tabs.value}
      onCategoryChange={model.setRepositoryCategory}
      filterLabel={t('forge.filterRepositories')}
      filter={model.repositoryFilter}
      onFilterChange={model.setRepositoryFilter}
      loading={model.parent.repositories.isLoading}
      loadingMore={model.parent.repositories.isFetchingNextPage}
      error={
        model.parent.repositories.error && (
          <>
            {model.parent.repositories.error.message}{' '}
            <button
              type="button"
              class="font-semibold underline"
              onClick={() =>
                void (model.parent.repositories.isFetchNextPageError
                  ? model.parent.repositories.fetchNextPage()
                  : model.parent.repositories.refetch())
              }
            >
              {t('common.retry')}
            </button>
          </>
        )
      }
      empty={
        model.parent.repositories.isSuccess &&
        !model.parent.repositories.hasNextPage &&
        model.loadedRepositories.length === 0
          ? t('forge.noRepositories')
          : undefined
      }
      noMatches={t('forge.noMatchingRepositories')}
      showList={
        model.loadedRepositories.length > 0 ||
        model.parent.repositories.hasNextPage
      }
      canLoadMore={
        model.parent.repositories.hasNextPage &&
        !model.parent.repositories.isFetching &&
        !model.parent.repositories.error
      }
      loadMore={() => void model.parent.repositories.fetchNextPage()}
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
              label: t('forge.pullRequestsFor', {
                repository: path,
              }),
              icon: <CodePullRequest className="size-4" aria-hidden="true" />,
              href: model.parent.resourceHref(id, null),
              open: () => model.parent.openGithubResource(id, null),
            },
            {
              label: t('forge.filesFor', {
                repository: path,
              }),
              icon: <Code className="size-4" aria-hidden="true" />,
              href: model.parent.resourceHref(id, null, 'files'),
              open: () => model.parent.openGithubResource(id, null, 'files'),
            },
          ],
        }),
      )}
    />
  );
};
