import { For } from 'solid-js';
import { MrStateBadge, RequestRow } from '@/entities/gitlab-merge-requests';
import type { ForgePullRequestFilter } from '@/shared/api/forge/contracts';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { CodePullRequest, Magnifier, Xmark } from '@/shared/lib/solid/icons';
import type { GithubRepositoryModel } from '../../../model/github/repository';
import { ForgeLoadMore } from '../load-more';
import { ForgeQueryStatus } from '../query-status';
import { ForgeTabs } from '../tabs';

const filters: [ForgePullRequestFilter, MessageKey][] = [
  ['opened', 'review.open2'],
  ['mine', 'review.mine'],
  ['merged', 'review.merged2'],
  ['closed', 'review.closed2'],
];
export const GithubPullRequestList = ({
  model,
}: {
  model: GithubRepositoryModel;
}) => {
  const items = derived(() =>
    model.pullRequests.data?.pages.flatMap(({ items }) => items),
  );
  return (
    <section class="w-full min-w-0" aria-labelledby="github-pr-heading">
      <h2
        id="github-pr-heading"
        class="mb-5 flex items-center gap-3 font-semibold text-2xl tracking-tight sm:text-[30px]"
      >
        <span
          class="grid size-8 shrink-0 place-items-center rounded-md bg-[var(--glass-selected)] text-[var(--glass-accent)]"
          aria-hidden="true"
        >
          <CodePullRequest width={21} height={21} />
        </span>
        {t('forge.pullRequests')}
      </h2>
      <div class="glass-panel overflow-hidden rounded-lg">
        <div class="flex flex-wrap items-center justify-between gap-3 border-[var(--glass-border)] border-b p-3 sm:p-4">
          <ForgeTabs
            label={t('review.mergeRequestFilters')}
            tabs={filters.map(([id, key]) => ({
              label: t(key),
              active: id === model.filter,
              onSelect: () => model.setFilter(id),
            }))}
          />
          <form
            role="search"
            class="relative flex w-full items-center sm:w-72"
            onSubmit={(event) => {
              event.preventDefault();
              model.setSearch(
                String(new FormData(event.currentTarget).get('q') ?? ''),
              );
            }}
          >
            <Magnifier
              width={16}
              height={16}
              className="pointer-events-none absolute left-3 text-fg-muted"
              aria-hidden="true"
            />
            <input
              class="glass-input h-10 w-full rounded-md pr-10 pl-9 text-sm"
              name="q"
              type="text"
              inputMode="search"
              value={model.search}
              aria-label={t('review.titleOrNumber')}
              placeholder={t('review.titleOrNumber')}
            />
            {model.search && (
              <button
                type="button"
                onClick={() => model.setSearch('')}
                aria-label={t('review.clearSearch')}
                class="absolute right-1 grid size-8 cursor-pointer place-items-center rounded-lg text-fg-muted hover:bg-[var(--glass-hover)] hover:text-fg-default"
              >
                <Xmark width={14} height={14} aria-hidden="true" />
              </button>
            )}
          </form>
        </div>
        {model.filter === 'mine' && <ForgeQueryStatus query={model.account} />}
        <ForgeQueryStatus query={model.pullRequests} />
        {items.value?.length === 0 && !model.pullRequests.hasNextPage && (
          <div
            role="status"
            class="grid justify-items-center gap-3 px-5 py-12 text-center"
          >
            <span
              class="grid size-11 place-items-center rounded-md bg-[var(--glass-control)] text-fg-muted"
              aria-hidden="true"
            >
              {model.search ? <Magnifier /> : <CodePullRequest />}
            </span>
            <p class="font-semibold text-sm">
              {t(
                model.filter === 'opened' && !model.search
                  ? 'forge.noPullRequests'
                  : 'forge.noMatchingPullRequests',
              )}
            </p>
          </div>
        )}
        <ul class="m-0 list-none divide-y divide-[var(--glass-border)] p-0">
          {items.value?.map((pr) => (
            <For each={[pr.number]}>
              {() => (
                <RequestRow
                  href={
                    model.parent.repository
                      ? model.parent.resourceHref(
                          model.parent.repository,
                          pr.number,
                        )
                      : undefined
                  }
                  statusId={`pr-list-status-${pr.number}`}
                  label={`#${pr.number} ${pr.title}`}
                  number={`#${pr.number}`}
                  title={pr.title}
                  authorName={pr.author?.name ?? t('review.unknownAuthor')}
                  avatarUrl={pr.author?.avatarUrl}
                  updatedAt={pr.updatedAt}
                  sourceBranch={pr.sourceBranch}
                  targetBranch={pr.targetBranch}
                  status={
                    <MrStateBadge
                      mergeRequest={{
                        state: pr.state === 'open' ? 'opened' : pr.state,
                        draft: pr.draft,
                      }}
                    />
                  }
                  onSelect={() => model.parent.openPullRequest(pr.number)}
                />
              )}
            </For>
          ))}
        </ul>
        {model.pullRequests.hasNextPage && (
          <div class="px-4 pb-4">
            <ForgeLoadMore query={model.pullRequests} />
          </div>
        )}
      </div>
    </section>
  );
};
