import { describe, expect, it } from 'vitest';
import { ReviewExposure } from './exposure';

describe('auto-review exposure', () => {
  it('requires every changed row, even if the end has already been read', () => {
    const progress = new ReviewExposure('diff', 3);
    progress.sample(['c'], 0);
    progress.sample(['c'], 800);
    expect(
      progress.finished({
        now: 5_000,
        movedPast: true,
        canFinishInPlace: true,
      }),
    ).toBe(false);
    progress.sample(['a', 'b'], 5_000);
    progress.sample(['a', 'b'], 5_800);
    expect(
      progress.finished({
        now: 5_800,
        movedPast: true,
        canFinishInPlace: false,
      }),
    ).toBe(true);
  });

  it('does not add together brief visits to the same line', () => {
    const progress = new ReviewExposure('diff', 1);
    progress.sample(['a'], 0);
    progress.sample([], 300);
    progress.sample(['a'], 650);
    progress.sample(['a'], 1_000);
    expect(progress.complete).toBe(false);
  });

  it('waits for either a transition or a pause at the end', () => {
    const progress = new ReviewExposure('diff', 1);
    progress.sample(['a'], 0);
    progress.sample(['a'], 700);
    expect(
      progress.finished({
        now: 5_000,
        movedPast: false,
        canFinishInPlace: false,
      }),
    ).toBe(false);
    expect(
      progress.finished({
        now: 2_000,
        movedPast: false,
        canFinishInPlace: true,
      }),
    ).toBe(false);
    expect(
      progress.finished({
        now: 2_300,
        movedPast: false,
        canFinishInPlace: true,
      }),
    ).toBe(true);
  });

  it('does not count time spent paused as time spent viewing', () => {
    const progress = new ReviewExposure('diff', 1);
    progress.sample(['a'], 0);
    progress.pause();
    progress.sample(['a'], 1_000);
    expect(progress.complete).toBe(false);
    progress.sample(['a'], 1_700);
    progress.pause();
    expect(
      progress.finished({
        now: 4_000,
        movedPast: false,
        canFinishInPlace: true,
      }),
    ).toBe(false);
    progress.sample(['a'], 4_000);
    expect(
      progress.finished({
        now: 4_000,
        movedPast: false,
        canFinishInPlace: true,
      }),
    ).toBe(false);
  });
});
