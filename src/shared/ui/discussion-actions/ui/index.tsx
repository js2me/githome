import { createSignal, Show, useContext } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  CirclePlusFill,
  EllipsisVertical,
  Link,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { Popup } from '@/shared/ui/popup/ui';
import { DiscussionActions } from '../model/context';

export function DiscussionActionsMenu(props: {
  discussionId: string;
  rootId: number;
}) {
  const action = useContext(DiscussionActions);
  const [open, setOpen] = createSignal(false);
  let trigger!: HTMLButtonElement;
  const close = () => setOpen(false);
  const itemClass =
    'gh-btn gh-btn-quiet w-full justify-start text-start whitespace-normal max-sm:[--gh-control-height:42px]';
  return (
    <Show when={action?.(props.discussionId, props.rootId)}>
      {(current) => (
        <Popup isOpen={open()} onClose={close}>
          <Popup.Trigger>
            {(ref) => (
              <button
                ref={(element) => {
                  trigger = element;
                  bindElement(element, () => ref);
                }}
                type="button"
                class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet"
                data-discussion-actions={props.discussionId}
                aria-expanded={open()}
                aria-haspopup="dialog"
                title={t('mrFollow.menu')}
                aria-label={t('mrFollow.menu')}
                onClick={() => setOpen((value) => !value)}
              >
                <EllipsisVertical aria-hidden="true" />
              </button>
            )}
          </Popup.Trigger>
          <Popup.Panel
            floating
            className="w-[min(15rem,calc(100vw-1.5rem))] overflow-y-auto p-1.5"
            ariaLabel={t('mrFollow.menu')}
          >
            <div
              class="grid min-w-0 gap-1"
              onFocusOut={({ relatedTarget, currentTarget }) => {
                if (
                  relatedTarget instanceof Node &&
                  relatedTarget !== trigger &&
                  !currentTarget.contains(relatedTarget)
                )
                  close();
              }}
            >
              <CopyButton
                value={current().href}
                className={itemClass}
                icon={<Link aria-hidden="true" />}
                label={t('mrFollow.copy')}
              />
              <Show when={current().followUp}>
                <button
                  type="button"
                  class={itemClass}
                  data-create-thread-issue
                  disabled={current().disabled}
                  onClick={() => {
                    const followUp = current().followUp;
                    close();
                    trigger.focus({ preventScroll: true });
                    followUp?.();
                  }}
                >
                  <CirclePlusFill className="shrink-0" aria-hidden="true" />
                  {t('issues.create')}
                </button>
              </Show>
            </div>
          </Popup.Panel>
        </Popup>
      )}
    </Show>
  );
}
