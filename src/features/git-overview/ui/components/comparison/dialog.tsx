import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowLeft,
  ArrowRightArrowLeft,
  Xmark,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { copyName, timeLabel } from '../../../model/list';
import { GitOverviewVM } from '../../../model/vm';
import { ComparisonCommits } from './commits';
import { ComparisonFiles } from './files';
import { ComparisonRange } from './range';
import { ComparisonStatus } from './status';
import '../../comparison.css';

export function ComparisonDialog() {
  const state = useViewModel(GitOverviewVM).comparison;
  const title = createUniqueId();
  const path = state.request!.expected.entry.path;
  const trigger = document.activeElement;
  onCleanup(() =>
    queueMicrotask(() => {
      if (
        trigger instanceof HTMLElement &&
        trigger.isConnected &&
        !document.querySelector('dialog:modal:not(#git-inspector)')
      )
        trigger.focus({ preventScroll: true });
    }),
  );
  return (
    <GlassDialog
      className="gh-dialog local-compare"
      data-local-compare
      aria-labelledby={title}
      ref={(node) => node?.showModal()}
      onCancel={(event) => {
        event.preventDefault();
        state.close();
      }}
      onClose={state.close}
    >
      <header class="gh-dialog-head">
        <div class="min-w-0">
          <h2
            id={title}
            class="gh-dialog-title flex min-w-0 flex-wrap items-center gap-x-2"
          >
            <ArrowRightArrowLeft
              className="size-4 shrink-0 text-fg-muted"
              aria-hidden="true"
            />
            {t('sync.compareTitle')}
            <span class="truncate font-normal text-fg-muted" title={path}>
              · {copyName(path).name}
            </span>
          </h2>
          <p title={path} class="gh-hint mt-1 truncate">
            {path}
          </p>
        </div>
        <button
          type="button"
          class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
          onClick={state.close}
          aria-label={t('common.close')}
        >
          <Xmark aria-hidden="true" />
        </button>
      </header>
      {!state.request?.commit && <ComparisonRange />}
      <div class="local-compare-tabs">
        <div class="git-filters">
          <button
            type="button"
            data-compare-files
            aria-pressed={state.section === 'files'}
            onClick={() => void state.show('files')}
          >
            {t('common.files')}
            <Show when={state.result}>
              {(result) => (
                <span class="git-total">{result().files.length}</span>
              )}
            </Show>
          </button>
          <button
            type="button"
            data-compare-commits
            aria-pressed={state.section === 'commits'}
            onClick={() => void state.show('commits')}
          >
            {t('workbench.commits')}
            <Show when={state.result}>
              {(result) => <span class="git-total">{result().total}</span>}
            </Show>
          </button>
        </div>
        <p class="gh-hint truncate">
          {state.request?.target.kind === 'upstream' && (
            <span class="font-medium text-fg-default">
              {state.request?.reverse ? t('sync.outgoing') : t('sync.incoming')}{' '}
              ·{' '}
            </span>
          )}
          {state.request?.target.kind === 'upstream'
            ? state.fetched
              ? t('sync.checkedAt', { time: timeLabel(state.fetched) })
              : t('sync.cached')
            : t('sync.compareDisk')}
        </p>
      </div>
      {state.request?.commit && (
        <div class="local-compare-selected">
          <button
            type="button"
            class="gh-btn gh-btn-sm shrink-0"
            data-compare-all
            onClick={() => void state.showCommit()}
          >
            <ArrowLeft aria-hidden="true" />
            {t('sync.compareAll')}
          </button>
          <code>{state.request?.commit?.slice(0, 8)}</code>
          <CopyButton
            iconOnly
            label={t('environments.copySha')}
            value={state.request?.commit ?? ''}
            className="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon"
          />
          <span class="min-w-0 truncate" title={state.commit?.subject}>
            {state.commit?.subject}
          </span>
        </div>
      )}
      <Show when={state.result} fallback={<ComparisonStatus />}>
        <Show when={state.section === 'commits'} fallback={<ComparisonFiles />}>
          <ComparisonCommits />
        </Show>
      </Show>
    </GlassDialog>
  );
}
