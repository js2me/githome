import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { getLocale, t } from '@/shared/lib/i18n';
import { canDelete } from '../../../model/remote/repository';
import { FilesPageVM } from '../../../model/vm';

const input = 'glass-input min-w-0 rounded-md px-3 py-2';
const button = 'glass-control rounded-md px-3 py-2 text-xs disabled:opacity-50';
export const Branches = (props: {
  mode:
    | 'protect'
    | 'unprotect'
    | 'branches'
    | 'newBranch'
    | 'removeBranch'
    | 'removeMerged';
}) => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const [search, setSearch] = createSignal('');
  const [recent, setRecent] = createSignal(true);
  const [confirm, setConfirm] = createSignal('');
  const name = () => ops.target?.name ?? model.projectPath;
  const list = createMemo(() => {
    const term = search().toLowerCase().trim();
    const rows = model.branchOptions.filter((item) =>
      item.name.toLowerCase().includes(term),
    );
    return recent()
      ? rows.sort((a, b) =>
          (b.commit?.committed_date ?? '').localeCompare(
            a.commit?.committed_date ?? '',
          ),
        )
      : rows;
  });
  return props.mode === 'branches' ? (
    <div class="grid gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label={t('files.filter')}
          placeholder={t('files.filter')}
          class={cn(input, 'flex-1')}
          onInput={(e) => setSearch(e.currentTarget.value)}
        />
        <button
          type="button"
          class={button}
          onClick={() => ops.open('newBranch')}
        >
          {t('files.newBranch')}
        </button>
        <button
          type="button"
          class={button}
          onClick={() => ops.open('compare')}
        >
          {t('files.compare')}
        </button>
      </div>
      <label class="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={recent()}
          onChange={(e) => setRecent(e.currentTarget.checked)}
        />
        {t('files.recent')}
      </label>
      <div class="max-h-[52dvh] divide-y divide-current/10 overflow-auto">
        {model.branchesQuery.isFetching && (
          <p role="status">{t('files.loadingBranches')}</p>
        )}
        {model.branchesStatus && (
          <p role="alert">{model.branchesStatus.message}</p>
        )}
        <For
          each={list()}
          fallback={
            !model.branchesQuery.isFetching && t('files.noBranchesFound')
          }
        >
          {(item) => (
            <div class="flex flex-wrap items-center gap-2 py-2">
              <button
                type="button"
                class="grid min-w-[min(100%,12rem)] flex-1 gap-1 text-left"
                onClick={() => {
                  ops.close();
                  model.selectBranch(item.name);
                }}
              >
                <span class="wrap-anywhere font-semibold text-fg-link hover:underline">
                  {item.name} {model.branchRef === item.name && '✓'}
                </span>
                <span class="flex flex-wrap items-center gap-2 text-fg-muted text-xs">
                  {item.default && <span>{t('files.default')}</span>}
                  {item.protected && <span>{t('files.protected')}</span>}
                  {item.merged && <span>{t('files.merged')}</span>}
                  <Show when={item.commit}>
                    {(commit) => (
                      <span class="truncate" title={commit().title}>
                        {commit().short_id} · {commit().author_name} ·{' '}
                        {commit().committed_date &&
                          new Date(commit().committed_date).toLocaleDateString(
                            getLocale(),
                          )}{' '}
                        · {commit().title}
                      </span>
                    )}
                  </Show>
                </span>
              </button>
              <button
                class={button}
                type="button"
                onClick={() => ops.open('compare', item)}
              >
                {t('files.compare')}
              </button>
              {ops.canProtect && (
                <button
                  type="button"
                  class={button}
                  onClick={() =>
                    ops.open(item.protected ? 'unprotect' : 'protect', item)
                  }
                >
                  {t(item.protected ? 'files.unprotect' : 'files.protect')}
                </button>
              )}
              {canDelete(item, model.defaultBranch) && (
                <button
                  type="button"
                  class={cn(button, 'text-rose-600 dark:text-rose-400')}
                  onClick={() => ops.open('removeBranch', item)}
                >
                  {t('files.removeBranch')}
                </button>
              )}
            </div>
          )}
        </For>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class={button}
          disabled={!model.ref}
          onClick={() => ops.open('archive')}
        >
          {t('files.archive')}
        </button>
        <button
          type="button"
          class={cn(button, 'text-rose-600 dark:text-rose-400')}
          disabled={
            !model.branchOptions.some(
              (item) => item.merged && canDelete(item, model.defaultBranch),
            )
          }
          onClick={() => ops.open('removeMerged')}
        >
          {t('files.removeMerged')}
        </button>
      </div>
    </div>
  ) : (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void ops.submit(new FormData(e.currentTarget));
      }}
    >
      <fieldset class="grid min-w-0 gap-3" disabled={ops.busy}>
        {props.mode === 'newBranch' ? (
          <>
            <label class="grid gap-1">
              {t('files.branch')}
              <input name="branch" required class={input} pattern=".*\S.*" />
            </label>
            <label class="grid gap-1">
              {t('files.from')}
              <input
                name="ref"
                required
                class={input}
                value={model.ref ?? ''}
                pattern=".*\S.*"
              />
            </label>
          </>
        ) : (
          <>
            {(props.mode === 'protect' || props.mode === 'unprotect') && (
              <>
                <p>
                  {props.mode === 'protect'
                    ? t('files.protectNotice')
                    : t('protection.confirm', { name: name() })}
                </p>
                <p class="text-fg-muted">{t('protection.overlap')}</p>
              </>
            )}
            {props.mode === 'removeMerged' && <p>{t('files.mergedNotice')}</p>}
            <label class="wrap-anywhere grid gap-1">
              {t(
                props.mode === 'protect' || props.mode === 'unprotect'
                  ? 'files.confirmChange'
                  : 'files.confirmName',
                { name: name() },
              )}
              <input
                name="confirm"
                class={input}
                required
                autocomplete="off"
                onInput={(e) => setConfirm(e.currentTarget.value)}
              />
            </label>
          </>
        )}
        <button
          class={cn(
            button,
            'justify-self-end',
            props.mode === 'newBranch' || props.mode === 'protect'
              ? 'text-fg-link'
              : 'text-rose-600 dark:text-rose-400',
          )}
          type="submit"
          disabled={
            props.mode !== 'newBranch' && (!name() || confirm() !== name())
          }
        >
          {t(`files.${props.mode}`)}
        </button>
      </fieldset>
    </form>
  );
};
