import { createUniqueId, For, type JSX } from 'solid-js';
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
  categoryLabel: string;
  category: T;
  tabs: readonly { id: T; labelKey: MessageKey }[];
  tabCount: (id: T) => string | number | null;
  onCategoryChange: (category: T) => void;
  filterLabel: string;
  filter: string;
  onFilterChange: (value: string) => void;
  projects: {
    id: string | number;
    href: string;
    name: string;
    path: string;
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
        <h2 id={id}>
          <Folders className="size-4 text-fg-muted" aria-hidden="true" />
          {props.title}
        </h2>
        {props.headerAction}
      </header>
      <div class="home-explorer-tools">
        <div class="relative">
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
        <label class="glass-input home-project-search">
          <Magnifier
            className="size-4 shrink-0 text-fg-muted"
            aria-hidden="true"
          />
          <input
            aria-label={props.filterLabel}
            placeholder={props.filterLabel}
            type="search"
            value={props.filter}
            onInput={(event) => props.onFilterChange(event.target.value)}
          />
        </label>
      </div>
      <div class="home-explorer-list">
        {props.loading && (
          <p class="home-explorer-message" role="status">
            {t('home.loadingProjects')}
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
                        <span class="block truncate font-medium text-[13px]">
                          {project.name}
                        </span>
                        <span class="block truncate font-mono text-[10px] text-fg-muted">
                          {project.path}
                        </span>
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
              <p class="home-explorer-message" role="status">
                {props.noMatches}
              </p>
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
            {t('home.loadingMoreProjects')}
          </p>
        )}
      </div>
    </section>
  );
};
