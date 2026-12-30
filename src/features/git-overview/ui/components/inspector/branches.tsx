import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRightArrowLeft,
  Check,
  Plus,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { canDeleteBranch, canFetch, knownDefaults } from '../../../model/list';
import { GitOverviewVM } from '../../../model/vm';

export function LocalBranches() {
  const model = useViewModel(GitOverviewVM);
  const row = () => model.inspected!;
  const state = () => row().snapshot!;
  const [draft, setDraft] = createSignal<string | null>(null);
  const branch = () => draft()?.trim();
  const disabled = () => model.busy || state().dirty || !!row().error;
  const branches = createMemo(() => {
    const snapshot = model.inspected?.snapshot;
    if (!snapshot) return [];
    const current = snapshot.checkout.branch;
    const query = model.branchFilter.trim().toLowerCase();
    return snapshot.branches
      .filter((b) => b.name.toLowerCase().includes(query))
      .sort((a, b) => Number(b.name === current) - Number(a.name === current));
  });
  const create = async () => {
    const expected = state().checkout;
    const name = branch();
    if (!name || !expected.head || disabled()) return;
    await model.run([row()], {
      kind: 'create',
      branch: name,
      expected,
      sha: expected.head,
    });
    if (model.inspected?.snapshot?.checkout.branch === name) {
      setDraft(null);
      model.branchFilter = '';
    }
  };
  return (
    <div class="git-branches">
      <Show
        when={draft() === null}
        fallback={
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
            class="git-new"
          >
            <label class="gh-field">
              {t('files.newBranch')}
              <input
                class="gh-input"
                name="branch"
                ref={(input) => queueMicrotask(() => input.focus())}
                value={draft() ?? ''}
                onInput={(e) => setDraft(e.currentTarget.value)}
                required
              />
            </label>
            <div class="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                onClick={() => setDraft(null)}
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                class="gh-btn gh-btn-sm gh-btn-primary"
                disabled={
                  disabled() ||
                  !branch() ||
                  state().branches.some((b) => b.name === branch())
                }
              >
                {t('sync.create')}
              </button>
            </div>
          </form>
        }
      >
        <div class="git-branch-tools">
          <input
            type="search"
            class="gh-input"
            aria-label={t('sync.findBranch')}
            placeholder={t('sync.findBranch')}
            value={model.branchFilter}
            onInput={(e) => {
              model.branchFilter = e.currentTarget.value;
            }}
          />
          <button
            type="button"
            class="gh-btn"
            disabled={disabled()}
            onClick={() => setDraft('')}
          >
            <Plus aria-hidden="true" />
            {t('files.newBranch')}
          </button>
        </div>
      </Show>
      {!knownDefaults(row()) &&
        canFetch(row()) &&
        !state().dirty &&
        state().branches.some((b) => b.merged) && (
          <p class="gh-hint mb-2">
            {t(row().fetched ? 'sync.defaultMissing' : 'sync.defaultRequired')}
          </p>
        )}
      <For
        each={branches()}
        fallback={<p class="gh-hint">{t('files.noBranchesFound')}</p>}
      >
        {(b) => {
          const current = () => b.name === state().checkout.branch;
          const review = (kind: 'delete' | 'switch') =>
            model.confirm({
              kind: 'branch',
              row: row(),
              operation: {
                kind,
                branch: b.name,
                sha: b.sha,
                expected: state().checkout,
              },
            });
          return (
            <div class="git-branch" data-current={current()}>
              <div class="min-w-0 flex-1">
                <code>{b.name}</code>
                {b.merged && !current() && state().checkout.branch && (
                  <p class="git-merged">
                    {t('sync.mergedInto', { branch: state().checkout.branch })}
                  </p>
                )}
                <div class="git-subline">
                  <span class="truncate" title={b.latest}>
                    {b.latest ?? b.sha.slice(0, 8)}
                  </span>
                </div>
              </div>
              <Show
                when={!current()}
                fallback={
                  <span class="git-current">
                    <Check className="size-3.5" aria-hidden="true" />
                    {t('sync.current')}
                  </span>
                }
              >
                {model.comparison.supported && (
                  <button
                    type="button"
                    class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet"
                    data-git-compare="branch"
                    title={t('sync.compareCurrent')}
                    aria-label={`${t('sync.compareCurrent')} · ${b.name}`}
                    disabled={model.busy}
                    onClick={() =>
                      void model.comparison.open(row(), {
                        kind: 'branch',
                        name: b.name,
                        sha: b.sha,
                      })
                    }
                  >
                    <ArrowRightArrowLeft aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  class="gh-btn gh-btn-sm"
                  disabled={disabled() || b.inUse}
                  title={b.inUse ? t('sync.occupied') : undefined}
                  onClick={() => review('switch')}
                >
                  {t('sync.go')}
                </button>
                {canDeleteBranch(row(), b) && (
                  <button
                    type="button"
                    class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet gh-btn-danger"
                    title={t('sync.delete')}
                    aria-label={`${t('sync.delete')} · ${b.name}`}
                    disabled={disabled()}
                    onClick={() => review('delete')}
                  >
                    <TrashBin aria-hidden="true" />
                  </button>
                )}
              </Show>
            </div>
          );
        }}
      </For>
    </div>
  );
}
