import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { CodePullRequest } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { FilesPageVM } from '../../../../model/vm';

export function FileRequests() {
  const model = useViewModel(FilesPageVM);
  const { activity } = model;
  const query = activity.fileRequests;
  const [open, setOpen] = createSignal(false);
  const title = () => t('files.fileRequests');
  const label = () =>
    activity.count
      ? `${title()} (${activity.count})`
      : t('files.fileRequestsError');
  return (
    <Show when={activity.count || query.error}>
      <Popup
        isOpen={open()}
        onClose={() => setOpen(false)}
        className="repository-file-requests-anchor"
      >
        <Popup.Trigger>
          {(ref) => (
            <button
              ref={(node) => bindElement(node, () => ref)}
              type="button"
              class="gh-btn gh-btn-sm gh-btn-quiet repository-file-requests"
              aria-haspopup="dialog"
              aria-expanded={open()}
              aria-label={label()}
              title={label()}
              onClick={() => setOpen(!open())}
            >
              <CodePullRequest aria-hidden="true" />
              {activity.count || '…'}
            </button>
          )}
        </Popup.Trigger>
        <Popup.Panel
          ariaLabel={title()}
          floating
          className="repository-request-list overflow-y-auto p-1!"
        >
          <div class="grid gap-1 px-3 py-2">
            <strong class="text-sm">{title()}</strong>
            <span class="gh-hint wrap-anywhere">
              {t('files.fileRequestsHint', { branch: model.branchRef })}
            </span>
          </div>
          <For each={activity.items}>
            {(item) => (
              <Link
                href={activity.requestHref(item.iid)}
                className="repository-file-request"
                onClick={() => setOpen(false)}
              >
                <span class="self-start font-mono text-fg-link">
                  !{item.iid}
                </span>
                <span class="grid min-w-0 gap-1">
                  <span class="wrap-anywhere font-medium">{item.title}</span>
                  <span class="gh-hint truncate" title={item.sourceBranch}>
                    {item.author?.username && <>@{item.author.username} · </>}
                    <bdi>{item.sourceBranch}</bdi>
                  </span>
                </span>
              </Link>
            )}
          </For>
          <Show when={query.error}>
            <div class="flex flex-wrap items-center gap-1 p-2">
              <span class="gh-error" role="alert">
                {t('files.fileRequestsError')}
              </span>
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                disabled={query.isFetching}
                onClick={() =>
                  void (query.isFetchNextPageError
                    ? query.fetchNextPage()
                    : query.refetch())
                }
              >
                {t('common.retry')}
              </button>
            </div>
          </Show>
          <Show when={query.hasNextPage && !query.error}>
            <button
              type="button"
              class="gh-btn gh-btn-quiet w-full"
              disabled={query.isFetching}
              onClick={() => void query.fetchNextPage()}
            >
              {t(query.isFetching ? 'common.loading' : 'environments.loadMore')}
            </button>
          </Show>
        </Popup.Panel>
      </Popup>
    </Show>
  );
}
