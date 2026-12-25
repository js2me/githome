import { t } from '@/shared/lib/i18n';
export const ForgeLoadMore = (props: {
  label?: string;
  query: {
    hasNextPage: boolean;
    isFetching: boolean;
    fetchNextPage: () => Promise<unknown>;
  };
}) => {
  return (
    <>
      {props.query.hasNextPage && (
        <button
          type="button"
          class="glass-control mt-3 rounded-lg px-3 py-2 text-sm"
          disabled={props.query.isFetching}
          onClick={() => void props.query.fetchNextPage()}
        >
          {props.label ?? t('forge.loadMore')}
        </button>
      )}
    </>
  );
};
