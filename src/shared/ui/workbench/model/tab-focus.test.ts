import { expect, it, vi } from 'vitest';
import { WorkbenchTabFocus } from './tab-focus';

function setup(isMacDesktop: boolean) {
  const focus = new WorkbenchTabFocus(isMacDesktop);
  const target = new EventTarget();
  const lifecycle = new AbortController();
  focus.connectShortcuts(target, lifecycle.signal);

  function keydown(options: KeyboardEventInit = {}) {
    const event = Object.assign(new Event('keydown', { cancelable: true }), {
      code: 'KeyW',
      key: 'w',
      metaKey: true,
      ...options,
    });
    target.dispatchEvent(event);
    return event;
  }

  function setActiveClose(click: () => void) {
    focus.activeClose({ click } as HTMLButtonElement);
  }

  return { focus, keydown, setActiveClose, lifecycle };
}

it('closes only the active workspace tab for each Cmd+W press on Mac', () => {
  const { keydown, setActiveClose } = setup(true);
  const next = vi.fn();
  const active = vi.fn(() => setActiveClose(next));
  setActiveClose(active);

  expect(keydown({ key: 'ц' }).defaultPrevented).toBe(true);
  expect(active).toHaveBeenCalledOnce();
  expect(keydown({ repeat: true }).defaultPrevented).toBe(true);
  expect(next).not.toHaveBeenCalled();
  keydown();
  expect(next).toHaveBeenCalledOnce();
});

it('leaves other Cmd+W chords alone and does nothing on Home or after unmount', () => {
  const { focus, keydown, setActiveClose, lifecycle } = setup(true);
  const click = vi.fn();
  setActiveClose(click);
  for (const options of [
    { altKey: true },
    { ctrlKey: true },
    { shiftKey: true },
    { metaKey: false },
    { isComposing: true },
  ]) {
    expect(keydown(options).defaultPrevented).toBe(false);
  }
  focus.activeClose(null);
  expect(keydown().defaultPrevented).toBe(true);
  lifecycle.abort();
  expect(keydown().defaultPrevented).toBe(false);
  expect(click).not.toHaveBeenCalled();
});

it('leaves Cmd+W alone outside Mac desktop and retains Ctrl+F4', () => {
  const { keydown, setActiveClose } = setup(false);
  const click = vi.fn();
  setActiveClose(click);

  expect(keydown().defaultPrevented).toBe(false);
  expect(click).not.toHaveBeenCalled();
  expect(
    keydown({ code: 'F4', key: 'F4', ctrlKey: true, metaKey: false })
      .defaultPrevented,
  ).toBe(true);
  expect(click).toHaveBeenCalledOnce();
});

it('keeps the workspace in place while a modal draft is open', () => {
  const { keydown, setActiveClose, focus } = setup(true);
  const close = vi.fn();
  const closest = vi.fn();
  focus.homeRef({ closest } as unknown as HTMLButtonElement);
  setActiveClose(close);
  const querySelector = vi.fn(
    (selector: string) => selector === 'dialog:modal',
  );
  vi.stubGlobal('document', { querySelector });
  try {
    expect(keydown().defaultPrevented).toBe(true);
    for (const key of ['F4', 'Tab']) {
      expect(
        keydown({ key, ctrlKey: true, metaKey: false }).defaultPrevented,
      ).toBe(true);
    }
    expect(close).not.toHaveBeenCalled();
    expect(closest).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
  keydown();
  expect(close).toHaveBeenCalledOnce();
});
