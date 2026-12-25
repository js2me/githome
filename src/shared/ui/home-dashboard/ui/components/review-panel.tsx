import { createUniqueId, For, type JSX } from 'solid-js';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { ChevronDown, CodePullRequest } from '@/shared/lib/solid/icons';
export const HomeReviewPanel = <T extends string>(props: {
  title: string;
  scopes: readonly (readonly [T, MessageKey])[];
  scope: T;
  onScopeChange: (scope: T) => void;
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
          <For each={props.scopes}>
            {([value, label]) => (
              <button
                type="button"
                aria-pressed={props.scope === value}
                class="home-scope"
                onClick={() => props.onScopeChange(value)}
              >
                {t(label)}
              </button>
            )}
          </For>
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
