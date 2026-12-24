import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { CodeCommits } from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { Select } from '@/shared/ui/select/ui';
import { ReviewCommitPickerVM } from '../model/vm';
export const ReviewCommitPicker = withPropsViewModel(
  ReviewCommitPickerVM,
  ({ model }) => {
    const menu = derived(() => model.menu.current);
    return (
      <div class="inline-flex items-center gap-1">
        <Select
          detailsRef={model.payload.pickerRef}
          className="mr-commit-picker"
          size="s"
          menuAlign="start"
          menuLabel={
            model.payload.selected
              ? (model.payload.selected.label ??
                model.payload.selected.sha.slice(0, 8))
              : t('workbench.commits')
          }
          menuIcon={<CodeCommits className="size-3.5" />}
          onOpenChange={model.setOpen}
          popup={{
            className: 'mr-commit-menu',
            ref: model.menu,
            content: (
              <>
                <button
                  type="button"
                  class="mr-commit-row"
                  aria-current={
                    model.payload.selected === null ? 'true' : undefined
                  }
                  onClick={model.payload.onReset}
                >
                  {t('workbench.allChanges')}
                </button>
                {model.payload.children}
                {model.open &&
                  menu.value &&
                  model.payload.query.hasNextPage &&
                  !model.payload.query.isFetchNextPageError && (
                    <LoadMoreSentinel
                      root={menu.value}
                      disabled={model.payload.query.isFetching}
                      onLoadMore={model.loadMore}
                    />
                  )}
                {model.payload.query.isFetchingNextPage && (
                  <p
                    class="py-2 text-center text-fg-muted text-xs"
                    role="status"
                  >
                    {t('common.loading')}
                  </p>
                )}
                {model.payload.query.isFetchNextPageError && (
                  <button
                    type="button"
                    class="glass-control m-1 rounded-md px-2 py-1 text-xs"
                    disabled={model.payload.query.isFetching}
                    onClick={model.loadMore}
                  >
                    {t('common.retry')}
                  </button>
                )}
              </>
            ),
          }}
        />
      </div>
    );
  },
);
