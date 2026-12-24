import { createMemo } from 'solid-js';
import type { GithubCommit } from '@/shared/api/github/workspace/commits/api';
import { t } from '@/shared/lib/i18n';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';

interface CommitList {
  data?: {
    pages: {
      items: GithubCommit[];
    }[];
  };
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  hasNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
}
export const GithubCommitSelect = (props: {
  query: CommitList;
  selected: string | null;
  onSelect: (sha: string | null) => void;
  defaultLabel: string;
}) => {
  const commits = createMemo(
    () => props.query.data?.pages.flatMap(({ items }) => items) ?? [],
  );
  const missing = createMemo(
    () =>
      props.selected && !commits().some(({ sha }) => sha === props.selected),
  );
  return (
    <div class="flex min-w-0 flex-wrap items-center gap-2 p-2">
      <select
        class="glass-control w-full min-w-0 rounded-lg px-2 py-1 text-sm"
        aria-label={t('workbench.commits')}
        value={props.selected ?? ''}
        onChange={(event) => props.onSelect(event.target.value || null)}
      >
        <option value="">{props.defaultLabel}</option>
        {missing() && (
          <option value={props.selected!}>
            {props.selected!.slice(0, 12)}
          </option>
        )}
        {commits().map(({ sha, commit }) => (
          <option value={sha}>
            {sha.slice(0, 7)} · {commit.message.split('\n', 1)[0]}
          </option>
        ))}
      </select>
      <ForgeQueryStatus query={props.query} />
      <ForgeLoadMore query={props.query} />
    </div>
  );
};
