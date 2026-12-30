import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { GitOverviewVM } from '../../model/vm';

export function GitReview() {
  const model = useViewModel(GitOverviewVM);
  return (
    <Show when={model.pending} keyed>
      {(review) => {
        const remove =
          review.kind === 'forget' ||
          (review.kind === 'branch' && review.operation.kind === 'delete');
        const title = () =>
          review.kind === 'forget'
            ? t('localCopies.confirmForget')
            : review.kind === 'pull'
              ? `${t('sync.pull')} · ${review.rows.length}`
              : (remove ? t('sync.delete') : t('sync.switch')) +
                ' «' +
                review.operation.branch +
                '»?';

        return (
          <ConfirmDialog
            title={title()}
            className="git-modal"
            danger={remove}
            blocked={model.busy}
            onCancel={() => {
              model.pending = null;
            }}
            onConfirm={model.accept}
            confirmLabel={t(
              review.kind === 'forget'
                ? 'localCopies.forget'
                : remove
                  ? 'management.delete'
                  : review.kind === 'pull'
                    ? 'sync.pull'
                    : 'sync.go',
            )}
          >
            {review.kind === 'pull' ? (
              <>
                <p>{t('sync.pullHint')}</p>
                {review.skipped > 0 && (
                  <p class="gh-hint mt-1">
                    {t('sync.skipped', { total: review.skipped })}
                  </p>
                )}
                <ul class="mt-3">
                  <For each={review.rows}>
                    {(row) => (
                      <li class="git-match">
                        <span>
                          <strong class="font-medium">{row.entry.path}</strong>
                          <code class="gh-hint">
                            {row.snapshot?.checkout.branch} ·{' '}
                            {row.snapshot?.checkout.head?.slice(0, 10)} →{' '}
                            {row.snapshot?.upstream?.sha.slice(0, 10)}
                          </code>
                        </span>
                      </li>
                    )}
                  </For>
                </ul>
              </>
            ) : (
              <>
                <p class="break-all font-medium">{review.row.entry.path}</p>
                {review.kind === 'branch' && (
                  <code class="gh-hint block break-all">
                    {review.operation.branch} ·{' '}
                    {review.operation.sha.slice(0, 10)}
                  </code>
                )}
                {review.kind === 'branch' &&
                  review.operation.kind === 'delete' && (
                    <p class="mt-2 break-all">
                      {t('sync.mergedInto', {
                        branch: review.operation.expected.branch,
                      })}
                    </p>
                  )}
                {remove && (
                  <p class="mt-3">
                    {t(
                      review.kind === 'forget'
                        ? 'sync.keepFolder'
                        : 'sync.localOnly',
                    )}
                  </p>
                )}
              </>
            )}
          </ConfirmDialog>
        );
      }}
    </Show>
  );
}
