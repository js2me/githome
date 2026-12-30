import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown, Code, Folder } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { Popup } from '@/shared/ui/popup/ui';
import type { CloneAddress } from '../../model/clone-addresses';
import { LocalCopiesVM } from '../../model/vm';

export function CloneMenu() {
  const model = useViewModel(LocalCopiesVM);
  const [open, setOpen] = createSignal(false);
  const [protocol, setProtocol] = createSignal<CloneAddress['protocol']>();
  const [result, setResult] = createSignal<'success' | 'failed'>();
  const current = createMemo(
    () =>
      model.addresses.find((row) => row.protocol === protocol()) ??
      model.addresses[0],
  );
  let panel!: HTMLDivElement;
  let trigger!: HTMLButtonElement;
  const close = () => setOpen(false);
  const show = () => {
    setOpen(true);
    setResult();
    queueMicrotask(() => {
      if (open())
        panel
          ?.querySelector<HTMLButtonElement>(
            'button[aria-pressed=true],button:enabled:not([aria-pressed])',
          )
          ?.focus({ preventScroll: true });
    });
  };
  const clone = async () => {
    setResult();
    const saved = await model.clone();
    if (model.unmountSignal.aborted) return;
    if (saved) setResult('success');
    else if (model.error) setResult('failed');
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
            aria-haspopup="dialog"
            aria-expanded={open()}
            class="gh-btn gh-btn-primary max-[370px]:px-1.5!"
            data-project-clone
            onClick={() => (open() ? close() : show())}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                show();
              }
            }}
          >
            <Code aria-hidden="true" className="max-[500px]:hidden" />
            {t('localCopies.clone')}
            <ChevronDown aria-hidden="true" className="max-[350px]:hidden" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        floating
        ariaLabel={t('cloneMenu.title')}
        className="w-[26rem] overflow-y-auto overscroll-contain bg-canvas-default!"
      >
        <div
          ref={panel}
          data-project-addresses
          class="grid min-w-0 gap-3 text-[13px] [overflow-wrap:anywhere]"
          onFocusOut={(event) => {
            if (
              event.relatedTarget &&
              event.relatedTarget !== trigger &&
              !panel.contains(event.relatedTarget as Node)
            )
              close();
          }}
        >
          <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <strong class="font-semibold">{t('cloneMenu.title')}</strong>
            <Show when={model.addresses.length > 1}>
              <div
                class="flex gap-0.5 rounded-lg bg-canvas-muted p-0.5"
                role="group"
                aria-label={t('cloneMenu.protocol')}
              >
                <For each={model.addresses}>
                  {(item) => (
                    <button
                      class="gh-btn gh-btn-sm"
                      classList={{ 'gh-btn-quiet': current() !== item }}
                      aria-pressed={current() === item}
                      data-clone-protocol={item.protocol}
                      type="button"
                      onClick={() => setProtocol(item.protocol)}
                    >
                      {item.protocol}
                    </button>
                  )}
                </For>
              </div>
            </Show>
          </div>
          <Show when={current()} keyed>
            {(item) => (
              <>
                <div class="grid min-w-0 gap-1.5">
                  <span class="gh-hint">
                    {t('cloneMenu.address', { protocol: item.protocol })}
                  </span>
                  <div class="flex min-w-0 items-center gap-2 rounded-md border border-border-default py-1 ps-2.5 pe-1">
                    <code
                      class="min-w-0 flex-1 select-all break-all [font-variant-ligatures:none]"
                      data-clone-address
                    >
                      {item.address}
                    </code>
                    <CopyButton
                      className="gh-btn gh-btn-quiet gh-btn-icon"
                      iconOnly
                      value={item.address}
                      label={t('cloneMenu.copyAddress', {
                        protocol: item.protocol,
                      })}
                    />
                  </div>
                </div>
                <div class="grid min-w-0 gap-1.5">
                  <span class="gh-hint">{t('cloneMenu.terminal')}</span>
                  <div class="flex min-w-0 items-center gap-2 rounded-md bg-canvas-muted py-1 ps-2.5 pe-1">
                    <code
                      class="min-w-0 flex-1 select-all break-all [font-variant-ligatures:none]"
                      data-clone-command
                    >
                      {item.command}
                    </code>
                    <CopyButton
                      className="gh-btn gh-btn-quiet gh-btn-icon"
                      iconOnly
                      value={item.command}
                      label={t('cloneMenu.copyCommand')}
                    />
                  </div>
                </div>
                <Show when={item.protocol === 'HTTP'}>
                  <p class="gh-error">{t('cloneMenu.insecure')}</p>
                </Show>
              </>
            )}
          </Show>
          <Show when={model.canClone}>
            <div class="grid min-w-0 gap-2 border-border-subtle border-t pt-3">
              <button
                type="button"
                class="gh-btn"
                data-native-clone
                disabled={model.busy}
                onClick={clone}
              >
                <Folder aria-hidden="true" />
                {t(model.cloning ? 'localCopies.cloning' : 'cloneMenu.native')}
              </button>
              <Show when={result() === 'success'}>
                <p role="status" class="gh-hint">
                  {t('localCopies.cloned')}
                </p>
              </Show>
              <Show when={result() === 'failed' && model.error}>
                <p role="alert" class="gh-error">
                  {model.error}
                </p>
              </Show>
            </div>
          </Show>
        </div>
      </Popup.Panel>
    </Popup>
  );
}
