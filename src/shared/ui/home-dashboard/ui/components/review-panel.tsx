import { ChevronDown, CodePullRequest } from '@gravity-ui/icons';
import { type ReactNode, useId } from 'react';
import { t } from '@/shared/lib/i18n';

export const HomeReviewPanel = ({
  title,
  scopes,
  loadMore,
  children,
}: {
  title: string;
  scopes: { id: string; label: string; active: boolean; select: () => void }[];
  loadMore?: { load: () => void; busy: boolean; loading: boolean };
  children: ReactNode;
}) => {
  const id = useId();
  return (
    <section className="home-panel home-review" aria-labelledby={id}>
      <header className="home-panel-header">
        <h2 id={id}>
          <CodePullRequest className="size-4 text-fg-muted" aria-hidden />
          {title}
        </h2>
        <div className="home-review-tabs" role="group" aria-label={title}>
          {scopes.map((scope) => (
            <button
              key={scope.id}
              type="button"
              aria-pressed={scope.active}
              className="home-scope"
              onClick={scope.select}
            >
              {scope.label}
            </button>
          ))}
        </div>
      </header>
      {children}
      {loadMore && (
        <div className="home-review-footer">
          <button
            type="button"
            className="glass-control inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs"
            disabled={loadMore.busy}
            onClick={loadMore.load}
          >
            {loadMore.loading ? t('common.loading') : t('home.showMore')}
            <ChevronDown className="size-3.5" aria-hidden />
          </button>
        </div>
      )}
    </section>
  );
};
