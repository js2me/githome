import { createSignal, For } from 'solid-js';
import type { ManagementAccess } from '@/shared/api/gitlab/endpoints/projects/management-access';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  ArrowUpToLine,
  ChevronDown,
  FolderCode,
  Folders,
  Plus,
} from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { allowed, type Creation } from '../../model/sections';

const items = [
  ['createProject', FolderCode],
  ['createGroup', Folders],
  ['importProject', ArrowUpToLine],
  ['importGroup', ArrowUpToLine],
] as const;

export function CreateMenu(props: {
  inGroup: boolean;
  access?: ManagementAccess;
  onSelect: (choice: Creation) => void;
}) {
  const [open, setOpen] = createSignal(false);
  let trigger!: HTMLButtonElement;
  let menu!: HTMLDivElement;
  const close = () => setOpen(false);
  const move = (offset: number, edge = false) => {
    const buttons = [...menu.querySelectorAll('button')];
    const index =
      document.activeElement instanceof HTMLButtonElement
        ? buttons.indexOf(document.activeElement)
        : -1;
    buttons[
      (buttons.length + (edge ? offset : index + offset)) % buttons.length
    ]?.focus();
  };
  const show = (last = false) => {
    setOpen(true);
    queueMicrotask(() => {
      if (open()) move(last ? -1 : 0, true);
    });
  };
  return (
    <Popup isOpen={open()} onClose={close} className="shrink-0">
      <Popup.Trigger>
        {(setRef) => (
          <button
            ref={(element) => {
              trigger = element;
              bindElement(element, () => setRef);
            }}
            type="button"
            class="gh-btn gh-btn-primary"
            classList={{ 'gh-btn-sm': !props.inGroup }}
            aria-haspopup="dialog"
            aria-expanded={open()}
            onClick={() => (open() ? close() : show())}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
              event.preventDefault();
              show(event.key === 'ArrowUp');
            }}
          >
            <Plus aria-hidden="true" />
            {t('management.create')}
            <ChevronDown aria-hidden="true" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        floating
        ariaLabel={t('management.new')}
        className="resource-create-popup"
      >
        <div
          ref={menu}
          class="resource-create-menu"
          onFocusOut={(event) => {
            if (
              event.relatedTarget &&
              event.relatedTarget !== trigger &&
              !menu.contains(event.relatedTarget as Node)
            )
              close();
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
              move(event.key === 'ArrowDown' ? 1 : -1);
            else if (event.key === 'Home' || event.key === 'End')
              move(event.key === 'Home' ? 0 : -1, true);
            else return;
            event.preventDefault();
          }}
        >
          <For
            each={items.filter(
              ([key]) => !props.inGroup || allowed(key, props.access ?? {}),
            )}
          >
            {([key, Icon]) => (
              <button
                type="button"
                classList={{
                  'resource-menu-divider': key === 'importProject',
                }}
                onClick={() => {
                  close();
                  trigger.focus({ preventScroll: true });
                  props.onSelect(key);
                }}
              >
                <Icon aria-hidden="true" />
                {t(
                  key === 'createGroup' && props.inGroup
                    ? 'management.createSubgroup'
                    : `management.${key}`,
                )}
              </button>
            )}
          </For>
        </div>
      </Popup.Panel>
    </Popup>
  );
}
