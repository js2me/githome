import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { BlameAction } from '../../../../model/remote/blame/page';
import { FilesPageVM } from '../../../../model/vm';
import { BlameGroup } from './group';
import { BlameNavigation } from './navigation';
import { BlameTools } from './tools';
import './blame.css';

export const Blame = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  let body: HTMLDivElement | undefined;
  const load = async (action: BlameAction) => {
    if (ops.busy) return;
    const focus = document.activeElement;
    const name =
      focus instanceof HTMLElement ? focus.dataset.blameControl : undefined;
    const current = ops.blame;
    const jump =
      action.type === 'page' && action.jump ? action.line : undefined;
    if (!jump || !current || jump < current.start || jump > current.end)
      await ops.loadBlame(action);
    const dialog = body?.closest('dialog[open]');
    if (!dialog) return;
    if (jump) {
      const anchor = body?.querySelector<HTMLElement>(
        `[data-blame-line="${jump}"]`,
      );
      anchor?.focus({ preventScroll: true });
      anchor?.scrollIntoView({ block: 'center', inline: 'nearest' });
      return;
    }
    if (current === ops.blame) return;
    const matching =
      name &&
      dialog.querySelector<HTMLElement>(
        `[data-blame-control="${name}"]:enabled`,
      );
    (matching || body)?.focus({ preventScroll: true });
  };
  return (
    <Show
      when={ops.blame}
      keyed
      fallback={
        <Show when={ops.error && !ops.busy}>
          <div class="gh-dialog-body">
            <button
              type="button"
              class="gh-btn"
              onClick={() => void load({ type: 'initial' })}
            >
              {t('common.retry')}
            </button>
          </div>
        </Show>
      }
    >
      {(page) => (
        <>
          <BlameTools page={page} onChange={load} />
          <div
            class="gh-dialog-body repository-blame-body"
            ref={body}
            tabindex="-1"
          >
            <div class="repository-blame">
              <For
                each={page.groups}
                fallback={
                  <p class="gh-hint p-4">{t('files.noCommitsFound')}</p>
                }
              >
                {(group) => (
                  <BlameGroup
                    group={group}
                    source={page.source}
                    onChange={load}
                  />
                )}
              </For>
            </div>
          </div>
          <Show when={page.groups.length}>
            <BlameNavigation page={page} onChange={load} />
          </Show>
        </>
      )}
    </Show>
  );
};
