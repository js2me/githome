import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { RepositoryEntry } from '@/shared/lib/repository-files/contracts';
import { displayGitPath } from '@/shared/lib/repository-files/path/display';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  ArrowDownToLine,
  ClockArrowRotateLeft,
  Copy,
  EllipsisVertical,
  Link,
  Lock,
} from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { FilesPageVM } from '../../../model/vm';

export const FolderActions = (props: { folder: RepositoryEntry }) => {
  const model = useViewModel(FilesPageVM);
  const clipboard = model.directoryClipboard;
  const [open, setOpen] = createSignal(false);
  const label = () =>
    t('folders.actions', { name: displayGitPath(props.folder.path) });
  let trigger: HTMLButtonElement;
  const toggle = (next: boolean) => {
    clipboard.reset();
    setOpen(next);
  };
  onCleanup(() => {
    if (open()) clipboard.reset();
  });
  const run = (mode: 'history' | 'archive' | 'locks') => {
    toggle(false);
    trigger.focus({ preventScroll: true });
    model.operations.open(mode, undefined, props.folder.path);
  };
  return (
    <Popup isOpen={open()} onClose={() => toggle(false)} className="shrink-0">
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            ref={(element) => {
              trigger = element;
              bindElement(element, () => ref);
            }}
            class="gh-btn gh-btn-quiet gh-btn-sm gh-btn-icon text-fg-muted group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 [@media(hover:hover)]:opacity-0"
            aria-label={label()}
            title={label()}
            data-directory-menu={props.folder.path}
            aria-haspopup="dialog"
            aria-expanded={open()}
            onClick={() => toggle(!open())}
          >
            <EllipsisVertical aria-hidden="true" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        ariaLabel={label()}
        className="repository-file-menu w-max overflow-auto p-1!"
        floating
      >
        <button
          type="button"
          data-directory-history
          onClick={() => run('history')}
        >
          <ClockArrowRotateLeft aria-hidden="true" />
          {t('folders.history')}
        </button>
        <button
          type="button"
          data-directory-archive
          onClick={() => run('archive')}
        >
          <ArrowDownToLine aria-hidden="true" />
          {t('folders.download')}
        </button>
        <Show when={model.defaultBranch}>
          <button
            type="button"
            data-directory-locks={props.folder.path}
            aria-label={t('files.folderLocks', {
              name: displayGitPath(props.folder.path),
            })}
            onClick={() => run('locks')}
          >
            <Lock aria-hidden="true" />
            {t('folders.locks')}
          </button>
        </Show>
        <hr />
        <button
          type="button"
          data-directory-path
          onClick={() => void clipboard.copy(() => props.folder.path)}
        >
          <Copy aria-hidden="true" />
          {t('sync.copyPath')}
        </button>
        <button
          type="button"
          data-directory-link
          onClick={() => void model.copyFolderPermalink(props.folder)}
        >
          <Link aria-hidden="true" />
          {t('files.copyPermalink')}
        </button>
        <Show when={clipboard.status !== 'idle'}>
          <p role="status" class="gh-hint px-2 py-1">
            {t(
              clipboard.status === 'copied'
                ? 'files.copied'
                : 'files.copyFailed',
            )}
          </p>
        </Show>
      </Popup.Panel>
    </Popup>
  );
};
