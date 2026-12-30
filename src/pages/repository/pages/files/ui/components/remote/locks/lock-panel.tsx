import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import {
  ArrowsRotateRight,
  Check,
  Lock,
  LockOpen,
} from '@/shared/lib/solid/icons';
import type { LockReview } from '../../../../model/remote/locks/review';
import { FilesPageVM } from '../../../../model/vm';
import { DefaultLocks } from './default-locks';
import { ExclusiveLock } from './exclusive-lock';
import './locks.css';

export function LockPanel() {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const [pending, setPending] = createSignal<LockReview>();
  const confirm = () => pending() && pending() === ops.lockReview && pending();
  return (
    <>
      <div class="gh-dialog-body repository-lock-panel">
        <Show when={ops.lockUpdated}>
          {(change) => (
            <p class="flex gap-2 text-brand-ink" role="status">
              <Check aria-hidden="true" className="shrink-0" />
              {t(
                change() === 'create'
                  ? 'files.lockCreated'
                  : 'files.lockRemoved',
              )}
            </p>
          )}
        </Show>
        <Show when={ops.lockReview} keyed>
          {(review) => (
            <Show
              when={confirm()}
              fallback={
                <>
                  <DefaultLocks review={review} />
                  <Show when={!review.target.directory}>
                    <ExclusiveLock
                      review={review}
                      onRequest={() => setPending(review)}
                    />
                  </Show>
                </>
              }
            >
              <div class="grid gap-3" data-lock-confirm>
                <strong>
                  {t(
                    review.action === 'create'
                      ? 'files.lockAsk'
                      : 'files.unlockAsk',
                  )}
                </strong>
                <div class="grid min-w-0 gap-1 rounded-md bg-[var(--glass-hover)] p-3">
                  <span class="gh-hint wrap-anywhere">
                    {review.target.project} · @{review.exclusive.username}
                  </span>
                  <code class="wrap-anywhere whitespace-pre-wrap text-xs">
                    {displayGitPath(review.target.path)}
                  </code>
                </div>
                <p class="gh-hint">{t('files.lockImpact')}</p>
              </div>
            </Show>
          )}
        </Show>
      </div>
      <footer class="gh-dialog-foot">
        <Show
          when={confirm()}
          fallback={
            <>
              <button
                type="button"
                class="gh-btn gh-btn-quiet me-auto"
                disabled={ops.busy || !ops.lockTarget}
                data-lock-reload
                onClick={() => void ops.loadLocks()}
              >
                <ArrowsRotateRight aria-hidden="true" />
                {t('files.lockRefresh')}
              </button>
              <button
                type="button"
                class="gh-btn"
                disabled={ops.writing}
                onClick={ops.dismiss}
              >
                {t('common.close')}
              </button>
            </>
          }
        >
          {(review) => (
            <>
              <button
                type="button"
                class="gh-btn gh-btn-quiet"
                disabled={ops.writing}
                onClick={() => setPending(undefined)}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                class="gh-btn gh-btn-primary"
                disabled={ops.busy || !ops.canWrite}
                data-lock-submit
                onClick={() => void ops.updateLock(review())}
              >
                {review().action === 'create' ? (
                  <Lock aria-hidden="true" />
                ) : (
                  <LockOpen aria-hidden="true" />
                )}
                {t(
                  review().action === 'create'
                    ? 'files.lockCreate'
                    : 'files.lockRemove',
                )}
              </button>
            </>
          )}
        </Show>
      </footer>
    </>
  );
}
