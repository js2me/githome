import { CodeCommits } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { Select } from '@/shared/ui/select/ui';
import { ReviewCommitPickerVM } from '../model/vm';

export const ReviewCommitPicker = withPropsViewModel(
  ReviewCommitPickerVM,
  ({ model }) => {
    const { pickerRef, selected, query, onReset, children } = model.payload;
    const menu = model.menu.current;

    return (
      <div className="inline-flex items-center gap-1">
        <Select
          detailsRef={pickerRef}
          className="mr-commit-picker"
          size="s"
          menuAlign="start"
          menuLabel={t('workbench.commits')}
          menuIcon={<CodeCommits className="size-3.5" />}
          onOpenChange={model.setOpen}
          popup={{
            className: 'mr-commit-menu',
            ref: model.menu,
            content: (
              <>
                <button
                  type="button"
                  className="mr-commit-row"
                  aria-current={selected === null ? 'true' : undefined}
                  onClick={onReset}
                >
                  {t('workbench.allChanges')}
                </button>
                {children}
                {model.open &&
                  menu &&
                  query.hasNextPage &&
                  !query.isFetchNextPageError && (
                    <LoadMoreSentinel
                      root={menu}
                      disabled={query.isFetching}
                      onLoadMore={model.loadMore}
                    />
                  )}
                {query.isFetchingNextPage && (
                  <p
                    className="py-2 text-center text-fg-muted text-xs"
                    role="status"
                  >
                    {t('common.loading')}
                  </p>
                )}
                {query.isFetchNextPageError && (
                  <button
                    type="button"
                    className="glass-control m-1 rounded-md px-2 py-1 text-xs"
                    disabled={query.isFetching}
                    onClick={model.loadMore}
                  >
                    {t('common.retry')}
                  </button>
                )}
              </>
            ),
          }}
        />
        {selected && (
          <code className="text-fg-muted text-xs" title={selected.sha}>
            {selected.label ?? selected.sha.slice(0, 8)}
          </code>
        )}
      </div>
    );
  },
);
