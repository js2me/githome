import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { checkoutLabel } from '@/features/local-copies/model/context';
import { t } from '@/shared/lib/i18n';
import { type CopyRow, canPull } from '../../model/overview';
import { GitOverviewVM } from '../../model/vm';

const control =
  'glass-control rounded-md px-2 py-1 text-xs disabled:opacity-50';
export const CheckoutRow = (props: { row: CopyRow }) => {
  const model = useViewModel(GitOverviewVM);
  const row = props.row;
  const state = row.snapshot;
  const checkout = state?.checkout;
  const pending = () =>
    model.pending?.row === row ? model.pending.operation : null;
  return (
    <article class="border-[var(--glass-border)] border-t py-3 text-xs">
      <div class="flex flex-wrap items-center gap-2">
        <input
          type="checkbox"
          aria-label={row.entry.path}
          checked={model.selected.has(row.entry.id)}
          onChange={() => model.toggle(row.entry.id)}
        />
        <button
          class="min-w-0 flex-1 break-all text-left font-semibold text-fg-link text-sm"
          type="button"
          onClick={() => model.openFiles(row)}
        >
          {row.entry.path}
        </button>
        {checkout?.tracking && (
          <button
            type="button"
            class={control}
            disabled={model.busy}
            onClick={() => void model.run([row])}
          >
            {t('sync.fetch')}
          </button>
        )}
        {canPull(row) && (
          <button
            type="button"
            class={control}
            disabled={model.busy}
            onClick={() => void model.run([row], 'pull')}
          >
            {t('sync.pull')}
          </button>
        )}
      </div>
      {state && checkout && (
        <div class="mt-1 ml-5 break-all">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <strong class="font-mono">
              {checkoutLabel(checkout.branch, checkout.head)}
            </strong>
            {checkout.tracking && (
              <span>
                → {checkout.tracking.remote}/{checkout.tracking.branch}
              </span>
            )}
            <span>{t(state.dirty ? 'sync.dirty' : 'sync.clean')}</span>
            {state.upstream ? (
              <strong>
                {t('sync.incoming')} ↓{state.upstream.behind} ·{' '}
                {t('sync.outgoing')} ↑{state.upstream.ahead}
              </strong>
            ) : (
              <span>{t('sync.unknown')}</span>
            )}
            <span class="text-fg-muted">
              {row.fetched
                ? new Date(row.fetched).toLocaleTimeString()
                : t('sync.cached')}
            </span>
          </div>
          <div class="mt-1 text-fg-muted">{state.latest}</div>
          <For each={state.upstream?.incoming}>
            {(commit) => <p class="mt-1 font-mono">↓ {commit}</p>}
          </For>
          {checkout.head && (
            <details class="mt-2">
              <summary class="cursor-pointer">
                {t('sync.branches')} · {state.branches.length}
              </summary>
              <form
                class="my-2 flex flex-wrap gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const branch = String(
                    new FormData(event.currentTarget).get('branch') ?? '',
                  ).trim();
                  if (branch && checkout.head)
                    void model.run([row], {
                      kind: 'create',
                      branch,
                      expected: checkout,
                      sha: checkout.head,
                    });
                }}
              >
                <input
                  name="branch"
                  required
                  class="glass-input rounded-md px-2 py-1"
                  aria-label={t('files.newBranch')}
                  placeholder={t('files.newBranch')}
                />
                <button
                  type="submit"
                  disabled={model.busy || state.dirty}
                  class={control}
                >
                  {t('sync.create')}
                </button>
              </form>
              <For
                each={state.branches.filter((b) => b.name !== checkout.branch)}
              >
                {(branch) => (
                  <div class="mt-1 flex flex-wrap items-center gap-2">
                    <code>{branch.name}</code>
                    <span class="text-fg-muted">
                      {branch.sha.slice(0, 8)} · {branch.latest}
                    </span>
                    <button
                      class={control}
                      type="button"
                      disabled={model.busy || state.dirty}
                      onClick={() =>
                        model.confirm(row, {
                          kind: 'switch',
                          branch: branch.name,
                          sha: branch.sha,
                          expected: checkout,
                        })
                      }
                    >
                      {t('sync.switch')}
                    </button>
                    {branch.merged &&
                      checkout.branch &&
                      row.defaultBranch &&
                      row.defaultBranch !== branch.name && (
                        <button
                          type="button"
                          class={control}
                          disabled={model.busy || state.dirty}
                          onClick={() =>
                            model.confirm(row, {
                              kind: 'delete',
                              branch: branch.name,
                              sha: branch.sha,
                              expected: checkout,
                            })
                          }
                        >
                          {t('sync.delete')}
                        </button>
                      )}
                  </div>
                )}
              </For>
              <Show when={pending()}>
                {(op) => (
                  <div class="my-2 flex flex-wrap items-center gap-2">
                    <strong>
                      {t(
                        op().kind === 'delete' ? 'sync.delete' : 'sync.switch',
                      )}{' '}
                      «{op().branch}»?
                    </strong>
                    <button
                      type="button"
                      class={control}
                      onClick={() => {
                        model.pending = null;
                      }}
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      disabled={model.busy}
                      class={control}
                      onClick={() => void model.run([row], op())}
                    >
                      {t('sync.confirm')}
                    </button>
                  </div>
                )}
              </Show>
            </details>
          )}
        </div>
      )}
      {row.error && (
        <p role="alert" class="mt-1 text-[var(--color-danger-fg)]">
          {row.error}
        </p>
      )}
    </article>
  );
};
