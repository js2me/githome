import { useViewModel } from 'mobx-view-model-solid';
import { mediaQuery } from 'mobx-web-api';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowDownToLine,
  ArrowRotateRight,
  ArrowsRotateRight,
  BranchesDown,
  Plus,
  Xmark,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { timeLabel } from '../../model/list';
import { GitOverviewVM } from '../../model/vm';

export function GitHeader() {
  const model = useViewModel(GitOverviewVM);
  const busy = () => model.busy || model.picker.busy || model.restoring;
  const compact = () => mediaQuery.match('(width < 700px)');
  const dense = () =>
    mediaQuery.match('(width < 1100px)') ||
    (model.mergedCount > 0 && mediaQuery.match('(width < 1300px)'));
  const shortSelection = () => dense() || !!model.chosen.length;
  const source = () =>
    model.lastFetch
      ? t('sync.fetched', {
          checked: model.rows.filter((r) => r.fetched).length,
          total: model.rows.length,
        })
      : t('sync.cached');
  return (
    <header class="git-header">
      <div class="git-heading">
        <h1>{t('sync.title')}</h1>
        <Show when={model.available}>
          <div class="git-source">
            <span
              class="truncate"
              title={model.globals.stores.settings.activeConnection?.gitlabUrl}
            >
              {model.globals.stores.settings.activeConnection?.gitlabUrl.replace(
                /^https?:\/\//,
                '',
              )}
            </span>
            <span role="status">
              <Show
                when={!busy()}
                fallback={
                  <>
                    {t('common.loading')}{' '}
                    {model.busy &&
                      model.total > 0 &&
                      `${model.update?.completed ?? model.completed}/${model.total}`}
                  </>
                }
              >
                {model.rows.length > 0 && (
                  <>
                    {source()}
                    {model.scanned &&
                      ` · ${timeLabel(model.lastFetch || model.scanned)}`}
                  </>
                )}
              </Show>
            </span>
            <button
              type="button"
              class="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon"
              title={t('sync.scan')}
              aria-label={t('sync.scan')}
              disabled={busy()}
              onClick={() => void model.run()}
            >
              <ArrowRotateRight aria-hidden="true" />
            </button>
          </div>
        </Show>
      </div>
      <Show when={!model.restoring && model.rows.length}>
        <div class="git-actions">
          {model.picker.available && (
            <button
              type="button"
              class="gh-btn gh-btn-quiet git-add"
              classList={{ 'gh-btn-icon': shortSelection() }}
              disabled={busy()}
              title={t('sync.pick')}
              aria-label={t('sync.pick')}
              onClick={model.picker.pick}
            >
              <Plus aria-hidden="true" />
              {!shortSelection() && t('sync.pick')}
            </button>
          )}
          <Show when={model.chosen.length}>
            <button
              type="button"
              class="gh-btn git-selection"
              title={t('sync.clear')}
              aria-label={t('sync.clear')}
              aria-description={t('sync.selected', {
                total: model.chosen.length,
              })}
              onClick={() => model.selectAll(false)}
            >
              {dense()
                ? model.chosen.length
                : t('sync.selected', { total: model.chosen.length })}
              <Xmark aria-hidden="true" />
            </button>
          </Show>
          <Show when={model.mergedCount}>
            <button
              type="button"
              data-git-cleanup
              class="gh-btn"
              classList={{ 'gh-btn-icon': compact() }}
              disabled={busy()}
              title={t('sync.cleanupTitle')}
              aria-label={`${t('sync.cleanupTitle')} · ${model.mergedCount}`}
              onClick={model.openCleanup}
            >
              <BranchesDown aria-hidden="true" />
              {!compact() && (
                <>
                  {t('sync.cleanup')}{' '}
                  <span class="git-total">{model.mergedCount}</span>
                </>
              )}
            </button>
          </Show>
          <fieldset disabled={busy() || !model.targets.length}>
            <CopyButton
              className={dense() ? 'gh-btn gh-btn-icon' : 'gh-btn'}
              iconOnly={dense()}
              label={`${t('sync.copy')} · ${model.targets.length}`}
              value={model.context}
              ariaLabel={`${t('sync.copy')} · ${model.targets.length}`}
            />
          </fieldset>
          <button
            type="button"
            data-git-fetch
            class="gh-btn"
            classList={{
              'gh-btn-primary': !model.updatable.length,
              'gh-btn-icon': compact() && !!model.updatable.length,
            }}
            aria-label={`${t('sync.fetch')} · ${model.fetchable.length}`}
            title={t('sync.hint')}
            disabled={busy() || !model.fetchable.length}
            onClick={() => void model.run(model.fetchable)}
          >
            <ArrowsRotateRight
              aria-hidden="true"
              className={
                model.busy && model.activity === 'fetch'
                  ? 'motion-safe:animate-spin'
                  : ''
              }
            />
            {(!compact() || !model.updatable.length) && (
              <>
                {t('sync.fetch')}
                <span class="git-total">{model.fetchable.length}</span>
              </>
            )}
          </button>
          <Show when={model.updatable.length}>
            <button
              type="button"
              class="gh-btn gh-btn-primary"
              data-git-pull
              disabled={busy()}
              onClick={() => model.reviewBatch()}
            >
              <ArrowDownToLine aria-hidden="true" />
              {t('sync.pull')}{' '}
              <span class="git-total">{model.updatable.length}</span>
            </button>
          </Show>
        </div>
      </Show>
    </header>
  );
}
