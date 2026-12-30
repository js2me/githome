import { createSignal, For, Show } from 'solid-js';
import type { PatternReview } from '@/shared/lib/gitlab/protection/patterns';
import { t } from '@/shared/lib/i18n';
import { TriangleExclamation } from '@/shared/lib/solid/icons';

export function Impact(props: { review: PatternReview }) {
  const [limit, setLimit] = createSignal(4);
  const review = () => props.review;
  const wildcard = () => review().name.includes('*');
  return (
    <Show when={wildcard() || review().related.length}>
      <div
        class="mt-3 grid min-w-0 gap-2 rounded-lg bg-[var(--glass-hover)] p-3 text-sm"
        data-rule-impact
        role="status"
      >
        <Show when={wildcard()}>
          <strong class="flex gap-2" data-all-branches={review().all}>
            {review().all && (
              <TriangleExclamation
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-danger-fg"
              />
            )}
            {t(review().all ? 'protection.allMatches' : 'protection.matches', {
              count: review().matches.length,
            })}
          </strong>
          <Show when={review().matches.length}>
            <ul
              class="grid max-h-28 min-w-0 gap-1 overflow-y-auto overscroll-contain font-mono text-xs"
              data-affected-branches
            >
              <For each={review().matches.slice(0, limit())}>
                {(name) => (
                  <li class="wrap-anywhere">
                    <bdi>{name}</bdi>
                  </li>
                )}
              </For>
            </ul>
            <Show when={review().matches.length > limit()}>
              <button
                type="button"
                class="gh-btn gh-btn-sm justify-self-start"
                onClick={() => setLimit(limit() + 50)}
              >
                {t('environments.loadMore')}
              </button>
            </Show>
          </Show>
        </Show>
        <Show when={review().related.length}>
          <p class="font-medium">{t('protection.alsoApplies')}</p>
          <ul
            class="grid max-h-24 gap-1 overflow-y-auto text-xs"
            data-related-rules
          >
            <For each={review().related}>
              {(rule) => (
                <li class="wrap-anywhere">
                  <code>
                    <bdi>{rule.name}</bdi>
                  </code>
                  {rule.inherited && <> · {t('protection.inherited')}</>}
                  {rule.code_owner_approval_required && (
                    <> · {t('protection.ownersOn')}</>
                  )}
                </li>
              )}
            </For>
          </ul>
          <span class="gh-hint">{t('protection.overlap')}</span>
        </Show>
      </div>
    </Show>
  );
}
