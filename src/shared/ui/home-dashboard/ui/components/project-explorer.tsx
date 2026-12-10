import { ChevronDown, Folders, Magnifier } from '@gravity-ui/icons';
import { type ReactNode, useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';

export const HomeProjectExplorer = ({
  title,
  categoryLabel,
  category,
  tabs,
  onCategoryChange,
  filterLabel,
  filter,
  onFilterChange,
  projects,
  loading,
  loadingMore,
  error,
  empty,
  noMatches,
  showList,
  canLoadMore,
  loadMore,
}: {
  title: string;
  categoryLabel: string;
  category: string;
  tabs: { id: string; label: string }[];
  onCategoryChange: (category: string) => void;
  filterLabel: string;
  filter: string;
  onFilterChange: (value: string) => void;
  projects: {
    id: string | number;
    href: string;
    name: string;
    path: string;
    avatar: ReactNode;
    open: () => void;
    actions: {
      href: string;
      label: string;
      icon: ReactNode;
      open: () => void;
    }[];
  }[];
  loading: boolean;
  loadingMore: boolean;
  error?: ReactNode;
  empty?: string;
  noMatches: string;
  showList: boolean;
  canLoadMore: boolean;
  loadMore: () => void;
}) => {
  const id = useId();
  return (
    <section className="home-panel home-projects" aria-labelledby={id}>
      <header className="home-panel-header">
        <h2 id={id}>
          <Folders className="size-4 text-fg-muted" aria-hidden />
          {title}
        </h2>
      </header>
      <div className="home-explorer-tools">
        <div className="relative">
          <select
            aria-label={categoryLabel}
            className="glass-control home-project-category"
            value={category}
            onChange={(event) => onCategoryChange(event.target.value)}
          >
            {tabs.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-fg-muted"
            aria-hidden
          />
        </div>
        <label className="glass-input home-project-search">
          <Magnifier className="size-4 shrink-0 text-fg-muted" aria-hidden />
          <input
            aria-label={filterLabel}
            placeholder={filterLabel}
            type="search"
            value={filter}
            onChange={(event) => onFilterChange(event.target.value)}
          />
        </label>
      </div>
      <div className="home-explorer-list">
        {loading && (
          <p className="home-explorer-message" role="status">
            {t('home.loadingProjects')}
          </p>
        )}
        {error && (
          <StatusMessage className="m-2 break-words" error>
            {error}
          </StatusMessage>
        )}
        {empty && <p className="home-explorer-message">{empty}</p>}
        {showList && (
          <>
            {projects.length ? (
              <ul className="list-none">
                {projects.map((project) => (
                  <li key={project.id} className="home-project">
                    <button
                      className="home-project-row"
                      type="button"
                      title={project.path}
                      data-workspace-href={project.href}
                      onClick={project.open}
                    >
                      {project.avatar}
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-[13px]">
                          {project.name}
                        </span>
                        <span className="block truncate font-mono text-[10px] text-fg-muted">
                          {project.path}
                        </span>
                      </span>
                    </button>
                    {project.actions.map(({ label, icon, href, open }) => (
                      <button
                        key={label}
                        className="home-project-action"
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
              <p className="home-explorer-message" role="status">
                {noMatches}
              </p>
            )}
            {filter.trim() ? (
              canLoadMore && (
                <button
                  type="button"
                  className="glass-control m-2 rounded-md px-3 py-1.5 text-xs"
                  onClick={loadMore}
                >
                  {t('home.showMore')}
                </button>
              )
            ) : (
              <LoadMoreSentinel disabled={!canLoadMore} onLoadMore={loadMore} />
            )}
          </>
        )}
        {loadingMore && (
          <p className="home-explorer-message" role="status">
            {t('home.loadingMoreProjects')}
          </p>
        )}
      </div>
    </section>
  );
};
