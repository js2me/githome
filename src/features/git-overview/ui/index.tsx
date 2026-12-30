import { withViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Folders, FolderTree, Plus, Xmark } from '@/shared/lib/solid/icons';
import { GitOverviewVM } from '../model/vm';
import { CleanupDialog } from './components/cleanup/dialog';
import { ComparisonDialog } from './components/comparison/dialog';
import { CopyPicker } from './components/copy-picker';
import { GitHeader } from './components/header';
import { CheckoutDetails } from './components/inspector/details';
import { GitReview } from './components/review';
import { CheckoutTable } from './components/table';
import './overview.css';
import './inspector.css';

export const GitOverview = withViewModel(GitOverviewVM, ({ model }) => (
  <section class="git-screen" aria-label={t('sync.title')}>
    <GitHeader />
    {(model.error || model.result || model.selectionCleared) && (
      <div class="flex items-center gap-3 rounded-lg bg-canvas-subtle px-3 py-1">
        <div class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          {model.result && (
            <span class="text-brand-ink" role="status">
              {model.result}
            </span>
          )}
          {model.error && (
            <span class="gh-error" role="alert">
              {model.error}
            </span>
          )}
          {model.selectionCleared && (
            <span role="status">{t('sync.selectionCleared')}</span>
          )}
        </div>
        <button
          class="gh-btn gh-btn-icon gh-btn-quiet gh-btn-sm ml-auto"
          type="button"
          aria-label={t('common.close')}
          onClick={() => {
            model.error = '';
            model.result = '';
            model.selectionCleared = false;
          }}
        >
          <Xmark aria-hidden="true" />
        </button>
      </div>
    )}
    {model.picker.error && !model.picker.hasResult && (
      <p class="gh-error" role="alert">
        {model.picker.error}
      </p>
    )}
    <Show
      when={!model.restoring && model.rows.length}
      fallback={
        <div class="git-empty">
          <Folders aria-hidden="true" className="size-9 text-fg-muted" />
          <Show
            when={model.available}
            fallback={
              <>
                <p>{t('sync.desktop')}</p>
                <button
                  type="button"
                  class="gh-btn"
                  onClick={() => model.globals.navigation.tabState.openHome()}
                >
                  {t('workbench.home')}
                </button>
              </>
            }
          >
            <Show
              when={!model.busy && !model.picker.busy && !model.restoring}
              fallback={<p role="status">{t('common.loading')}</p>}
            >
              <h2>{t('localCopies.empty')}</h2>
              <p>{t('sync.empty')}</p>
              {model.picker.available && (
                <button
                  type="button"
                  class="gh-btn gh-btn-primary"
                  onClick={model.picker.pick}
                >
                  <Plus aria-hidden="true" />
                  {t('sync.pick')}
                </button>
              )}
              {model.picker.canDiscover && (
                <button
                  type="button"
                  class="gh-btn"
                  data-find-copies
                  title={t('sync.findHint')}
                  onClick={model.picker.discover}
                >
                  <FolderTree aria-hidden="true" />
                  {t('sync.find')}
                </button>
              )}
            </Show>
          </Show>
        </div>
      }
    >
      <div class="git-workspace">
        <CheckoutTable />
        <CheckoutDetails />
      </div>
    </Show>
    <CopyPicker />
    <GitReview />
    <Show when={!!model.cleanup}>
      <CleanupDialog />
    </Show>
    <Show when={!!model.comparison.request}>
      <ComparisonDialog />
    </Show>
  </section>
));
