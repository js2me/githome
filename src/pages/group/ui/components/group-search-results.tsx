import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For, Show } from 'solid-js';
import { ResourceState } from '@/features/resource-management/ui/components/resource-state';
import { t } from '@/shared/lib/i18n';
import { Folder } from '@/shared/lib/solid/icons';
import { GroupAvatar } from '@/shared/ui/group-avatar/ui';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { GroupPageVM } from '../../model/vm';
import { GroupTreeDetails } from './group-tree-details';

export function GroupSearchResults() {
  const tree = useViewModel(GroupPageVM);
  const { search } = tree;
  const { routes } = tree.globals;
  const rows = createMemo(
    () => new Map(search.rows.map((row) => [row.key, row])),
  );
  return (
    <>
      <ul class="group-tree group-tree-results" aria-busy={search.loading}>
        <For each={[...rows().keys()]}>
          {(key) => (
            <Show when={rows().get(key)}>
              {(row) => {
                const item = () => row().item;
                const path = () => row().path;
                const project = () => {
                  const entry = item();
                  return 'path_with_namespace' in entry ? entry : undefined;
                };
                const url = () =>
                  project()
                    ? routes.repository.createUrl(
                        { projectId: item().id },
                        undefined,
                        false,
                      )
                    : routes.group.createUrl(
                        { groupPath: path() },
                        undefined,
                        false,
                      );
                return (
                  <li class="group-tree-row">
                    <div class="group-tree-name">
                      <Link
                        className="group-tree-link"
                        href={url()}
                        title={path()}
                      >
                        {project() ? (
                          <ProjectAvatar
                            className="size-6 shrink-0 rounded-md"
                            id={item().id}
                            avatarUrl={project()?.avatar_url}
                            name={item().name}
                          />
                        ) : (
                          <GroupAvatar
                            group={item()}
                            className="size-6 shrink-0 rounded-md object-cover"
                          >
                            <Folder
                              className="size-6 shrink-0 text-fg-muted"
                              aria-hidden="true"
                            />
                          </GroupAvatar>
                        )}
                        <span class="grid min-w-0 gap-0.5">
                          <span class="flex min-w-0 items-center gap-1.5">
                            <span class="truncate font-medium">
                              {item().name}
                            </span>
                            <ResourceState resource={item()} />
                          </span>
                          <span class="truncate font-mono text-fg-muted text-xs">
                            {path()}
                          </span>
                        </span>
                      </Link>
                    </div>
                    <GroupTreeDetails item={item()} />
                  </li>
                );
              }}
            </Show>
          )}
        </For>
      </ul>
      <footer class="group-search-summary">
        {search.loading ? (
          <span role="status">{t('common.loading')}</span>
        ) : (
          <>
            <span role="status">
              {search.incomplete
                ? t('group.partial')
                : search.rows.length
                  ? t('group.results', { count: search.rows.length })
                  : t('group.noMatches')}
            </span>
            {search.incomplete && (
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                onClick={search.retry}
              >
                {t('common.retry')}
              </button>
            )}
            {search.more && (
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                onClick={search.loadMore}
              >
                {t('home.showMore')}
              </button>
            )}
          </>
        )}
      </footer>
    </>
  );
}
