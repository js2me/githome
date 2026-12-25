import { createUniqueId, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronDown, Folders, Magnifier } from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
export const HomeProjectExplorer = (props: {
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
          {props.title}
        </h2>
      </header>
      <div class="home-explorer-tools">
        <div class="relative">
          <select
            aria-label={props.categoryLabel}
            class="glass-control home-project-category"
            value={props.category}
            onChange={(event) => props.onCategoryChange(event.target.value)}
          >
            {props.tabs.map(({ id, label }) => (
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
