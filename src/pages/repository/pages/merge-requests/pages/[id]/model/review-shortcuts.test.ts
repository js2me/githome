import { afterEach, expect, it, vi } from 'vitest';
import { connectReviewShortcuts } from './review-shortcuts';

class EditableTarget {
  readonly isContentEditable = true;
}

function setup() {
  vi.stubGlobal('HTMLElement', EditableTarget);
  const document = Object.assign(new EventTarget(), {
    querySelector: vi.fn((): object | null => null),
  });
  const lifecycle = new AbortController();
  const actions = {
    openPipeline: vi.fn(),
    openMerge: vi.fn(),
    setReaction: vi.fn(),
  };
  connectReviewShortcuts(
    document as unknown as Document,
    lifecycle.signal,
    actions,
  );
  const press = (
    code: string,
    options: KeyboardEventInit = {},
    path: object[] = [],
  ) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), {
      code,
      ctrlKey: true,
      ...options,
      composedPath: () => path,
    });
    document.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { actions, document, lifecycle, press };
}

afterEach(() => vi.unstubAllGlobals());

it('routes the four review shortcuts, including physical keys on other keyboard layouts', () => {
  const { actions, press } = setup();
  expect(press('KeyP', { key: 'з' })).toBe(true);
  expect(press('KeyM')).toBe(true);
  expect(press('KeyL')).toBe(true);
  expect(press('KeyL', { shiftKey: true })).toBe(true);
  expect(actions.openPipeline).toHaveBeenCalledOnce();
  expect(actions.openMerge).toHaveBeenCalledOnce();
  expect(actions.setReaction.mock.calls).toEqual([
    ['thumbsup'],
    ['thumbsdown'],
  ]);
});

it('ignores editing, dialogs, unrelated modifiers, and repeated keydowns', () => {
  const { actions, document, press } = setup();
  expect(press('KeyP', {}, [new EditableTarget()])).toBe(false);
  expect(press('KeyP', { shiftKey: true })).toBe(false);
  expect(press('KeyM', { altKey: true })).toBe(false);
  expect(press('KeyL', { isComposing: true })).toBe(false);
  expect(press('KeyL', { repeat: true })).toBe(true);
  document.querySelector.mockReturnValue({});
  expect(press('KeyM')).toBe(false);
  expect(actions.openPipeline).not.toHaveBeenCalled();
  expect(actions.openMerge).not.toHaveBeenCalled();
  expect(actions.setReaction).not.toHaveBeenCalled();
});

it('stops using the review shortcuts when its lifecycle ends', () => {
  const { actions, lifecycle, press } = setup();
  lifecycle.abort();
  expect(press('KeyM')).toBe(false);
  expect(actions.openMerge).not.toHaveBeenCalled();
});
