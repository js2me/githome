import { For, Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import {
  ArrowUpRightFromSquare,
  CodeFork,
  Lock,
} from '@/shared/lib/solid/icons';
import type { LockReview } from '../../../../model/remote/locks/review';

export function DefaultLocks(props: { review: LockReview }) {
  const paths = props.review.paths;
  const target = props.review.target;
  return (
    <section data-default-locks>
      <h3>
        <CodeFork aria-hidden="true" />
        <span>{t('files.lockDefault', { branch: target.defaultBranch })}</span>
      </h3>
      <Show
        when={paths.status === 'ready'}
        fallback={
          <p class="gh-hint">
            {t(
              paths.status === 'error' ? 'files.lockNoData' : 'files.lockTier',
            )}
          </p>
        }
      >
        <Show when={paths.rows.length} fallback={<p>{t('files.lockFree')}</p>}>
          <ul class="grid max-h-48 gap-2 overflow-auto overscroll-contain">
            <For each={paths.rows}>
              {(row) => (
                <li class="grid min-w-0 gap-1">
                  <p class="flex min-w-0 items-center gap-2">
                    <Lock
                      className="shrink-0 text-fg-muted"
                      aria-hidden="true"
                    />
                    <span class="font-medium">
                      {row.user?.username
                        ? `@${row.user.username}`
                        : row.user?.name || t('review.unknownAuthor')}
                    </span>
                    <time class="gh-hint" dateTime={row.createdAt}>
                      {new Date(row.createdAt).toLocaleString(getLocale(), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </time>
                  </p>
                  <Show when={row.path !== target.path}>
                    <p class="gh-hint">
                      {t(
                        target.path.startsWith(`${row.path}/`)
                          ? 'files.lockParent'
                          : 'files.lockChild',
                      )}
                      {' · '}
                      <code class="whitespace-pre-wrap">
                        <bdi>{displayGitPath(row.path)}</bdi>
                      </code>
                    </p>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Show>
      <a
        class="gh-btn gh-btn-sm justify-self-start"
        href={props.review.url}
        target="_blank"
        rel="noreferrer"
      >
        <ArrowUpRightFromSquare aria-hidden="true" />
        {t('files.lockManage')}
      </a>
    </section>
  );
}
