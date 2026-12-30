import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Globals } from '@/shared/model/globals';
import { DiffSearchVM } from './diff-search';

describe('diff search', () => {
  let model: DiffSearchVM;
  const owner = {};

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', { getElementById: () => null });
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      setTimeout(() => callback(0), 16),
    );
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
    vi.stubGlobal('scheduler', {
      yield: () => new Promise<void>((resolve) => setTimeout(resolve, 50)),
    });
    model = new DiffSearchVM({} as Globals, {
      id: 'diff-search',
      payload: { children: null },
    });
  });

  afterEach(() => {
    model.didUnmount();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('focuses a newly mounted field before the next key and never selects later input', async () => {
    const input = { focus: vi.fn(), select: vi.fn(), blur: vi.fn() };
    model.open();
    model.inputRef(input as unknown as HTMLInputElement);
    await Promise.resolve();
    expect(input.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(input.select).toHaveBeenCalledOnce();
    model.setQuery('session240Key4');
    await vi.advanceTimersByTimeAsync(16);
    expect(input.select).toHaveBeenCalledOnce();
    model.inputRef(null);
    model.open();
    model.onClose();
    model.inputRef(input as unknown as HTMLInputElement);
    await Promise.resolve();
    expect(input.focus).toHaveBeenCalledOnce();
  });

  it('loads offscreen matches on demand and follows the active range after remount', async () => {
    model.registerFiles(owner, [
      [
        'file',
        {
          path: 'f',
          lines: [
            { rowId: 'first', text: 'AB' },
            { rowId: 'later', text: 'ab Ab' },
          ],
        },
        vi.fn(),
      ],
    ]);
    model.setQuery('ab');
    await vi.advanceTimersByTimeAsync(250);
    model.onNext();
    const store = model.highlights;
    const subscribe = store.subscriptionFor('later');
    const changed = vi.fn();
    const stop = subscribe(changed);
    expect(store.subscriptionFor('later')).toBe(subscribe);
    expect(store.getRowState('later')).toEqual({
      ranges: [
        { start: 0, end: 2 },
        { start: 3, end: 5 },
      ],
      activeRange: { start: 0, end: 2 },
    });
    model.onNext();
    expect(changed).toHaveBeenCalledOnce();
    expect(store.getRowState('later').activeRange).toEqual({
      start: 3,
      end: 5,
    });
    stop();
    model.onNext();
    expect(store.getRowState('later').activeRange).toBeNull();
    expect(changed).toHaveBeenCalledOnce();
  });

  it('waits for typing to pause before jumping to the latest query', async () => {
    const scroll = vi.fn();
    model.registerFiles(owner, [
      [
        'file',
        {
          path: 'file.ts',
          lines: [
            { rowId: 'first', text: 'any' },
            { rowId: 'second', text: 'alpha' },
          ],
        },
        scroll,
      ],
    ]);

    model.setQuery('a');
    await vi.advanceTimersByTimeAsync(150);
    expect(model.matchCount).toBe(3);
    expect(scroll).not.toHaveBeenCalled();

    model.setQuery('alpha');
    await vi.advanceTimersByTimeAsync(199);
    expect(model.matchCount).toBe(1);
    expect(scroll).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(scroll).toHaveBeenCalledExactlyOnceWith(
      'second',
      expect.any(AbortSignal),
    );
  });

  it('updates matching rows once and clears immediately on close', async () => {
    model.registerFiles(owner, [
      [
        'file',
        { path: 'file.ts', lines: [{ rowId: 'row', text: 'alphabet' }] },
        vi.fn(),
      ],
    ]);
    model.setQuery('alp');
    await vi.advanceTimersByTimeAsync(16);
    const changed = vi.fn();
    const stop = model.highlights.subscriptionFor('row')(changed);
    try {
      model.setQuery('alph');
      model.setQuery('alpha');
      expect(changed).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(16);
      expect(changed).toHaveBeenCalledOnce();
      expect(model.highlights.getRowState('row').ranges).toEqual([
        { start: 0, end: 5 },
      ]);
      model.setQuery('missing');
      await vi.advanceTimersByTimeAsync(16);
      expect(model.highlights.getRowState('row').ranges).toEqual([]);
      model.setQuery('alpha');
      await vi.advanceTimersByTimeAsync(16);
      model.onClose();
      expect(model.highlights.getRowState('row').ranges).toEqual([]);
    } finally {
      stop();
    }
  });

  it('honors Enter during the initial search and cancels the jump on a new query', async () => {
    const scroll = vi.fn<(rowId: string, signal: AbortSignal) => void>();
    model.registerFiles(owner, [
      ['alpha', { path: 'alpha.ts', lines: [] }, scroll],
    ]);

    model.setQuery('alpha');
    model.onNext();
    expect(scroll).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(16);
    expect(scroll).toHaveBeenCalledOnce();
    const signal = scroll.mock.calls[0]?.[1];
    expect(signal?.aborted).toBe(false);

    model.setQuery('missing');
    expect(signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(model.isSearching).toBe(false);
    expect(model.matchCount).toBe(0);
    expect(scroll).toHaveBeenCalledOnce();
  });

  it('keeps completed results and the same selected match across a background refresh', async () => {
    const scroll = vi.fn();
    const file = {
      path: 'file.ts',
      lines: [
        { rowId: 'first', text: 'needle' },
        { rowId: 'second', text: 'needle' },
      ],
    };
    model.registerFiles(owner, [['file', file, scroll]]);
    model.setQuery('needle');
    await vi.advanceTimersByTimeAsync(200);
    model.onNext();
    scroll.mockClear();

    const additionalFile = {
      path: 'needle.ts',
      lines: Array.from({ length: 400 }, (_, index) => ({
        rowId: `blank-${index}`,
        text: '',
      })),
    };
    model.registerFiles(owner, [
      ['new', additionalFile, scroll],
      ['file', file, scroll],
    ]);
    await vi.advanceTimersByTimeAsync(30);
    expect(model.isSearching).toBe(true);
    expect(model.matchCount).toBe(2);
    expect(model.activeIndex).toBe(1);
    const previousHighlight = model.highlights.getRowState('second');

    await vi.advanceTimersByTimeAsync(50);
    expect(model.isSearching).toBe(false);
    expect(model.matchCount).toBe(3);
    expect(model.activeIndex).toBe(2);
    expect(model.highlights.getRowState('second')).toBe(previousHighlight);
    expect(scroll).not.toHaveBeenCalled();
  });
});
