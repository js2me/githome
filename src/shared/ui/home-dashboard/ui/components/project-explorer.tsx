import { createUniqueId, For, type JSX, Show } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { ChevronDown, Folders, Magnifier } from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';

function countSuffix(count: string | number | null) {
  return count == null ? '' : ` · ${count}`;
}

export const HomeProjectExplorer = <T extends string>(props: {
  title: string;
  headerAction?: JSX.Element;
  groups?: boolean;
  onChangeDirectory?: (groups: boolean) => void;
  categoryLabel: string;
  category: T;
  tabs: readonly { id: T; labelKey: MessageKey }[];
  tabCount: (id: T) => string | number | null;
  onCategoryChange: (category: T) => void;
  searchAll?: () => void;
  filterLabel: string;
  filterAction?: JSX.Element;
  selectedFilters?: JSX.Element;
  filter: string;
  onFilterChange: (value: string) => void;
  projects: {
    id: string | number;
    href: string;
    name: string;
    path: string;
    topics?: string[];
    archived?: boolean;
    pending?: boolean;
    avatar: JSX.Element;
    open: () => void;
    actions: {
      href: string;
      labelKey: MessageKey;
      icon: JSX.Element;
      open: () => void;
    }[];
  }[];
  loading: boolean;
  loadingMore: boolean;
  error?: JSX.Element;
  empty?: string;
  noMatches: string;
  showList: boolean;
  canLoadMore: boolean;
  loadMore: () => void;
}) => {
  const id = createUniqueId();
  return (
    <section class="home-panel home-projects" aria-labelledby={id}>
      <header class="home-panel-header">
        <h2 id={id} aria-label={props.title}>
          <Show
            when={props.onChangeDirectory}
            fallback={
              <>
                <Folders className="size-4 text-fg-muted" aria-hidden="true" />
                {props.title}
              </>
            }
          >
            <span class="home-directories">
              <For each={['projects', 'groups'] as const}>
                {(key) => (
                  <button
                    type="button"
                    data-directory={key}
                    aria-pressed={!!props.groups === (key === 'groups')}
                    onClick={() => props.onChangeDirectory?.(key === 'groups')}
                  >
                    {t(`home.${key}`)}
                  </button>
                )}
              </For>
            </span>
          </Show>
          {props.filter.trim() && props.showList && (
            <span class="home-project-match-count" role="status">
              {props.projects.length}
            </span>
          )}
        </h2>
        {props.headerAction}
      </header>
      <div class="home-explorer-tools">
        <div class="relative min-w-0">
          <select
            aria-label={props.categoryLabel}
            class="glass-control home-project-category"
            value={props.category}
            onChange={(event) =>
              props.onCategoryChange(event.currentTarget.value as T)
            }
          >
            <For each={props.tabs}>
              {({ id, labelKey }) => (
                <option value={id}>
                  {t(labelKey)}
                  {countSuffix(props.tabCount(id))}
                </option>
              )}
            </For>
          </select>
          <ChevronDown
            className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
        </div>
        <span class="glass-input home-project-search">
          <Magnifier
            className="size-4 shrink-0 text-fg-muted"
            aria-hidden="true"
          />
          <input
            aria-label={props.filterLabel}
            title={props.filterLabel}
            placeholder={t(
              props.groups ? 'management.groupSearch' : 'home.searchNameOrPath',
            )}
            type="search"
            value={props.filter}
            onInput={(event) => props.onFilterChange(event.target.value)}
          />
          {props.filterAction}
        </span>
      </div>
      {props.selectedFilters}
      <div class="home-explorer-list">
        {props.loading && (
          <p class="home-explorer-message" role="status">
            {t(props.groups ? 'common.loading' : 'home.loadingProjects')}
          </p>
        )}
        {props.error && (
          <StatusMessage className="m-2 break-words" error>
            {props.error}
          </StatusMessage>
        )}
        {props.empty && <p class="home-explorer-message">{props.empty}</p>}
        {props.showList && (
          <>
            {props.projects.length ? (
              <ul class="list-none">
                {props.projects.map((project) => (
                  <li class="home-project">
                    <button
                      class="home-project-row"
                      type="button"
                      title={project.path}
                      data-workspace-href={project.href}
                      onClick={project.open}
                    >
                      {project.avatar}
                      <span class="min-w-0">
                        <span class="flex min-w-0 items-center gap-1.5">
                          <span class="truncate font-medium text-[13px]">
                            {project.name}
                          </span>
                          {(project.archived || project.pending) && (
                            <span class="home-project-archived">
                              {t(
                                project.pending
                                  ? 'home.pendingRemoval'
                                  : 'home.archivedProject',
                              )}
                            </span>
                          )}
                        </span>
                        <span class="block truncate font-mono text-[11px] text-fg-muted">
                          {project.path}
                        </span>
                        <Show when={project.topics?.length}>
                          <span
                            class="mt-0.5 block truncate text-brand-ink text-xs"
                            data-row-topics
                          >
                            {project.topics?.join(' · ')}
                          </span>
                        </Show>
                      </span>
                    </button>
                    <For each={project.actions}>
                      {({ labelKey, icon, href, open }) => {
                        const label = () =>
                          t(labelKey, {
                            v1: project.path,
                            repository: project.path,
                          });
                        return (
                          <button
                            class="home-project-action"
                            type="button"
                            aria-label={label()}
                            title={label()}
                            data-workspace-href={href}
                            onClick={open}
                          >
                            {icon}
                          </button>
                        );
                      }}
                    </For>
                  </li>
                ))}
              </ul>
            ) : (
              !props.loadingMore && (
                <p class="home-explorer-message" role="status">
                  {props.noMatches}
                </p>
              )
            )}
            {props.filter.trim() ? (
              props.canLoadMore && (
                <button
                  type="button"
                  class="glass-control m-2 rounded-md px-3 py-1.5 text-xs"
                  onClick={props.loadMore}
                >
                  {t('home.showMore')}
                </button>
              )
            ) : (
              <LoadMoreSentinel
                disabled={!props.canLoadMore}
                onLoadMore={props.loadMore}
              />
            )}
          </>
        )}
        {props.loadingMore && (
          <p class="home-explorer-message" role="status">
            {t(props.groups ? 'common.loading' : 'home.loadingMoreProjects')}
          </p>
        )}
        {props.filter.trim() && props.searchAll && (
          <button
            class="gh-btn gh-btn-quiet gh-btn-sm m-2"
            type="button"
            data-search-projects
            onClick={() => props.searchAll?.()}
          >
            <Magnifier aria-hidden="true" />
            {t('home.searchAllProjects')}
          </button>
        )}
      </div>
    </section>
  );
};
