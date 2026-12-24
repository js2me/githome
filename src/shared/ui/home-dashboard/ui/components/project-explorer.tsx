import { createUniqueId, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronDown, Folders, Magnifier } from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
export const HomeProjectExplorer = (_props: {
  title: string;
  categoryLabel: string;
  category: string;
  tabs: {
    id: string;
    label: string;
  }[];
  onCategoryChange: (category: string) => void;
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
      label: string;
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
          {_props.title}
        </h2>
      </header>
      <div class="home-explorer-tools">
        <div class="relative">
          <select
            aria-label={_props.categoryLabel}
            class="glass-control home-project-category"
            value={_props.category}
            onChange={(event) => _props.onCategoryChange(event.target.value)}
          >
            {_props.tabs.map(({ id, label }) => (
              <option value={id}>{label}</option>
            ))}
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
            aria-label={_props.filterLabel}
            placeholder={_props.filterLabel}
            type="search"
            value={_props.filter}
            onInput={(event) => _props.onFilterChange(event.target.value)}
          />
        </label>
      </div>
      <div class="home-explorer-list">
        {_props.loading && (
          <p class="home-explorer-message" role="status">
            {t('home.loadingProjects')}
          </p>
        )}
        {_props.error && (
          <StatusMessage className="m-2 break-words" error>
            {_props.error}
          </StatusMessage>
        )}
        {_props.empty && <p class="home-explorer-message">{_props.empty}</p>}
        {_props.showList && (
          <>
            {_props.projects.length ? (
              <ul class="list-none">
                {_props.projects.map((project) => (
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
                    {project.actions.map(({ label, icon, href, open }) => (
                      <button
                        class="home-project-action"
                        type="button"
                        aria-label={label}
                        title={label}
                        data-workspace-href={href}
                        onClick={open}
                      >
                        {icon}
                      </button>
                    ))}
                  </li>
                ))}
              </ul>
            ) : (
              <p class="home-explorer-message" role="status">
                {_props.noMatches}
              </p>
            )}
            {_props.filter.trim() ? (
              _props.canLoadMore && (
                <button
                  type="button"
                  class="glass-control m-2 rounded-md px-3 py-1.5 text-xs"
                  onClick={_props.loadMore}
                >
                  {t('home.showMore')}
                </button>
              )
            ) : (
              <LoadMoreSentinel
                disabled={!_props.canLoadMore}
                onLoadMore={_props.loadMore}
              />
            )}
          </>
        )}
        {_props.loadingMore && (
          <p class="home-explorer-message" role="status">
            {t('home.loadingMoreProjects')}
          </p>
        )}
      </div>
    </section>
  );
};
