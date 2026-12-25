import { createUniqueId, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronDown, CodePullRequest } from '@/shared/lib/solid/icons';
export const HomeReviewPanel = (props: {
  title: string;
  scopes: {
    id: string;
    label: string;
    active: boolean;
    select: () => void;
  }[];
  loadMore?: {
    load: () => void;
    busy: boolean;
    loading: boolean;
  };
  children: JSX.Element;
}) => {
  const id = createUniqueId();
  return (
    <section class="home-panel home-review" aria-labelledby={id}>
      <header class="home-panel-header">
        <h2 id={id}>
          <CodePullRequest
            className="size-4 text-fg-muted"
            aria-hidden="true"
          />
          {props.title}
        </h2>
        <div class="home-review-tabs" role="group" aria-label={props.title}>
          {props.scopes.map((scope) => (
            <button
              type="button"
              aria-pressed={scope.active}
              class="home-scope"
              onClick={scope.select}
            >
              {scope.label}
            </button>
          ))}
        </div>
      </header>
      {props.children}
      {props.loadMore && (
        <div class="home-review-footer">
          <button
            type="button"
            class="glass-control inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs"
            disabled={props.loadMore.busy}
            onClick={props.loadMore.load}
          >
            {props.loadMore.loading ? t('common.loading') : t('home.showMore')}
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
};
