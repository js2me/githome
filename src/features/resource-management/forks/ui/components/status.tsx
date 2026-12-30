import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import {
  canChangeTarget,
  canDetach,
  canLink,
  canSync,
  ready,
} from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import { t } from '@/shared/lib/i18n';
import { ArrowRight, CodeFork, Lock, Pencil } from '@/shared/lib/solid/icons';
import { ForksVM } from '../../model/vm';

export function ForkStatus() {
  const model = useViewModel(ForksVM);
  const disabled = () => !model.available || model.busySync;
  return (
    <Show when={model.report}>
      {(current) => (
        <Show
          when={ready(current().status)}
          fallback={
            <p class="gh-hint" role="status">
              {t(
                current().status === 'failed'
                  ? 'forks.failedImport'
                  : current().status
                    ? 'forks.importing'
                    : 'forks.noStatus',
              )}
            </p>
          }
        >
          <Show
            when={current().forked}
            fallback={
              canLink(current()) && (
                <button
                  type="button"
                  data-fork-link
                  class="gh-btn gh-btn-sm justify-self-start"
                  disabled={disabled()}
                  onClick={() => model.start('link')}
                >
                  {t('forks.link')}
                </button>
              )
            }
          >
            <Show
              when={current().source}
              fallback={<p class="gh-hint">{t('forks.hidden')}</p>}
            >
              {(source) => (
                <section class="grid min-w-0 gap-3 border-border-subtle border-b pb-4">
                  <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span class="gh-hint">{t('forks.upstream')}</span>
                    <button
                      type="button"
                      class="min-w-0 cursor-pointer text-start font-semibold text-[var(--glass-accent)] hover:underline"
                      onClick={() => model.open(source())}
                    >
                      {source().fullPath}
                    </button>
                  </div>
                  <div class="flex min-w-0 flex-wrap items-center gap-2">
                    <Show when={current().comparison}>
                      {(details) => (
                        <>
                          <code
                            class="min-w-0 text-[13px]"
                            title={details().sourceSha}
                          >
                            {details().sourceBranch}
                          </code>
                          <ArrowRight
                            aria-hidden="true"
                            className="size-4 shrink-0 text-fg-muted"
                          />
                        </>
                      )}
                    </Show>
                    <button
                      type="button"
                      data-fork-branch
                      class="gh-btn gh-btn-sm max-w-full"
                      title={t('forks.branch')}
                      disabled={disabled()}
                      onClick={() => model.start('branch')}
                    >
                      {current().comparison?.protected ? (
                        <Lock aria-hidden="true" />
                      ) : (
                        <CodeFork aria-hidden="true" />
                      )}
                      <code class="min-w-0 truncate">
                        {current().branch || t('forks.branch')}
                      </code>
                      <Pencil aria-hidden="true" className="size-3" />
                    </button>
                    <Show when={current().comparison}>
                      {(details) => (
                        <span class="gh-hint tabular-nums" data-fork-counts>
                          {details().ahead || details().behind
                            ? t('forks.counts', {
                                ahead: details().ahead,
                                behind: details().behind,
                              })
                            : t('forks.equal')}
                        </span>
                      )}
                    </Show>
                    {canSync(current()) && (
                      <button
                        type="button"
                        data-fork-sync
                        class="gh-btn gh-btn-primary gh-btn-sm sm:ms-auto"
                        disabled={disabled()}
                        onClick={() => model.start('sync')}
                      >
                        {t('forks.sync')}
                      </button>
                    )}
                  </div>
                  <Show
                    when={current().comparison}
                    fallback={<p class="gh-hint">{t('forks.noComparison')}</p>}
                  >
                    {(details) => (
                      <>
                        {details().hasConflicts &&
                          model.feedback !== 'forks.conflict' && (
                            <p role="alert" class="gh-error">
                              {t('forks.conflict')}
                            </p>
                          )}
                        {details().isSyncing && !model.feedback && (
                          <p role="status" class="gh-hint">
                            {t('forks.busy')}
                          </p>
                        )}
                        {!details().canPush && details().behind > 0 && (
                          <p class="gh-hint">{t('forks.readOnly')}</p>
                        )}
                      </>
                    )}
                  </Show>
                  <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <Show when={canChangeTarget(current())}>
                      <button
                        type="button"
                        class="gh-btn gh-btn-quiet gh-btn-sm"
                        data-fork-default
                        disabled={disabled()}
                        onClick={() => model.start('default')}
                      >
                        {t('forks.default')} <Pencil aria-hidden="true" />
                      </button>
                    </Show>
                    <Show when={canDetach(current())}>
                      <button
                        type="button"
                        class="gh-btn gh-btn-quiet gh-btn-sm text-danger-fg sm:ms-auto"
                        data-fork-detach
                        disabled={disabled()}
                        onClick={() => model.start('detach')}
                      >
                        {t('forks.detach')}
                      </button>
                    </Show>
                  </div>
                </section>
              )}
            </Show>
          </Show>
        </Show>
      )}
    </Show>
  );
}
