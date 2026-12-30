import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { BranchesDown, Lock, LockOpen } from '@/shared/lib/solid/icons';
import type { LockReview } from '../../../../model/remote/locks/review';
import { FilesPageVM } from '../../../../model/vm';

export function ExclusiveLock(props: {
  review: LockReview;
  onRequest: () => void;
}) {
  const model = useViewModel(FilesPageVM);
  const { exclusive, action } = props.review;
  return (
    <section data-exclusive-lock>
      <h3>
        <BranchesDown aria-hidden="true" />
        {t('files.lockExclusive')}
      </h3>
      <Show
        when={exclusive.status === 'ready'}
        fallback={
          <p class="gh-hint">
            {t(
              exclusive.status === 'disabled'
                ? 'files.lockDisabled'
                : 'files.lockLfsError',
            )}
          </p>
        }
      >
        <Show when={exclusive.lock} fallback={<p>{t('files.lockFree')}</p>}>
          {(lock) => (
            <p class="flex flex-wrap items-center gap-2">
              <Lock aria-hidden="true" className="shrink-0 text-fg-muted" />
              <span class="font-medium">
                {exclusive.ours
                  ? `@${exclusive.username}`
                  : lock().owner?.name || t('review.unknownAuthor')}
              </span>
              <time class="gh-hint" dateTime={lock().locked_at}>
                {new Date(lock().locked_at).toLocaleString(getLocale(), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </p>
          )}
        </Show>
        <Show
          when={action}
          fallback={
            <p class="gh-hint">
              {t(
                exclusive.ours === false
                  ? 'files.lockOther'
                  : exclusive.head && !exclusive.lock && !exclusive.lockable
                    ? 'files.lockAttributes'
                    : 'files.lockReadOnly',
              )}
            </p>
          }
        >
          <button
            type="button"
            class="gh-btn gh-btn-sm justify-self-start"
            data-lock-request
            disabled={model.operations.busy || !model.operations.canWrite}
            onClick={props.onRequest}
          >
            {action === 'create' ? (
              <Lock aria-hidden="true" />
            ) : (
              <LockOpen aria-hidden="true" />
            )}
            {t(action === 'create' ? 'files.lockCreate' : 'files.lockRemove')}
          </button>
        </Show>
      </Show>
    </section>
  );
}
