import { mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
export const ForgeLoadMore = (_props: {
  label?: string;
  query: {
    hasNextPage: boolean;
    isFetching: boolean;
    fetchNextPage: () => Promise<unknown>;
  };
}) => {
  const _values = mergeProps(
    {
      label: t('forge.loadMore'),
    },
    _props,
  );
  return (
    <>
      {_values.query.hasNextPage && (
        <button
          type="button"
          class="glass-control mt-3 rounded-lg px-3 py-2 text-sm"
          disabled={_values.query.isFetching}
          onClick={() => void _values.query.fetchNextPage()}
        >
          {_values.label}
        </button>
      )}
    </>
  );
};
