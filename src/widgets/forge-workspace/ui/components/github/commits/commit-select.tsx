import type { GithubCommit } from '@/shared/api/github/workspace/commits/api';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const GithubCommitSelect = (_props: {
  query: CommitList;
  selected: string | null;
  onSelect: (sha: string | null) => void;
  defaultLabel: string;
}) => {
  const commits = derived(
    () => _props.query.data?.pages.flatMap(({ items }) => items) ?? [],
  );
  const missing = derived(
    () =>
      _props.selected &&
      !commits.value.some(({ sha }) => sha === _props.selected),
  );
  return (
    <div class="flex min-w-0 flex-wrap items-center gap-2 p-2">
      <select
        class="glass-control w-full min-w-0 rounded-lg px-2 py-1 text-sm"
        aria-label={t('workbench.commits')}
        value={_props.selected ?? ''}
        onChange={(event) => _props.onSelect(event.target.value || null)}
      >
        <option value="">{_props.defaultLabel}</option>
        {missing.value && (
          <option value={_props.selected!}>
            {_props.selected!.slice(0, 12)}
          </option>
        )}
        {commits.value.map(({ sha, commit }) => (
          <option value={sha}>
            {sha.slice(0, 7)} · {commit.message.split('\n', 1)[0]}
          </option>
        ))}
      </select>
      <ForgeQueryStatus query={_props.query} />
      <ForgeLoadMore query={_props.query} />
    </div>
  );
};
