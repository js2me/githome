import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ChevronDown,
  Folders,
  FolderTree,
  Plus,
} from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { GitOverviewVM } from '../../model/vm';

export function AddFolders(props: { compact: boolean; disabled: boolean }) {
  const { picker } = useViewModel(GitOverviewVM);
  const [open, setOpen] = createSignal(false);
  const close = () => setOpen(false);
  let trigger: HTMLButtonElement | undefined;
  const run = (pick: () => Promise<void>) => {
    close();
    trigger?.focus({ preventScroll: true });
    void pick();
  };
  return (
    <div class="git-add">
      <button
        type="button"
        class="gh-btn gh-btn-quiet"
        classList={{ 'gh-btn-icon': props.compact }}
        disabled={props.disabled}
        title={t('sync.pick')}
        aria-label={t('sync.pick')}
        onClick={picker.pick}
      >
        <Plus aria-hidden="true" />
        {!props.compact && t('sync.pick')}
      </button>
      <Show when={picker.canDiscover}>
        <Popup isOpen={open()} onClose={close}>
          <Popup.Trigger>
            {(ref) => (
              <button
                type="button"
                ref={(el) => {
                  trigger = el;
                  ref(el);
                }}
                class="gh-btn gh-btn-quiet gh-btn-icon git-add-options"
                aria-haspopup="dialog"
                aria-expanded={open()}
                title={t('sync.find')}
                aria-label={t('sync.addOptions')}
                onClick={() => setOpen(!open())}
                disabled={props.disabled}
                data-add-options
              >
                <ChevronDown aria-hidden="true" />
              </button>
            )}
          </Popup.Trigger>
          <Popup.Panel
            ariaLabel={t('sync.addOptions')}
            floating
            className="git-add-menu"
          >
            <button
              type="button"
              onClick={() => run(picker.pick)}
              ref={(button) =>
                queueMicrotask(() => button.focus({ preventScroll: true }))
              }
            >
              <Folders aria-hidden="true" />
              <span>{t('sync.folders')}</span>
            </button>
            <button
              type="button"
              onClick={() => run(picker.discover)}
              data-find-copies
            >
              <FolderTree aria-hidden="true" />
              <span>
                {t('sync.find')}
                <small class="gh-hint">{t('sync.findHint')}</small>
              </span>
            </button>
          </Popup.Panel>
        </Popup>
      </Show>
    </div>
  );
}
