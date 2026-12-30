import { action, actionBound, observable } from '@xmob/core';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  getDiffFileElementId,
  getReviewFileKey,
} from '@/shared/lib/diff/diff-search';
import {
  getDiffFileScrollOffset,
  scrollToDiffFile,
} from '@/shared/lib/diff/navigation/scroll-to-diff-file';

const ACTIVE_FILE_MARKER_PX = 128;
const SCROLLED_TO_BOTTOM_THRESHOLD_PX = 48;

interface DiffFileAnchor {
  key: string;
  element: HTMLElement;
}

const getActiveDiffFileKey = (files: DiffFileAnchor[]) => {
  const last = files[files.length - 1];
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  if (
    maxScroll - window.scrollY <= SCROLLED_TO_BOTTOM_THRESHOLD_PX &&
    last.element.getBoundingClientRect().top < window.innerHeight
  ) {
    return last.key;
  }

  // The anchors are in display order, including any open reviewed stack.
  let low = 0;
  let high = files.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (
      files[middle].element.getBoundingClientRect().top <= ACTIVE_FILE_MARKER_PX
    ) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return files[Math.max(0, low - 1)].key;
};

const findDiffList = (ids: Iterable<string>) => {
  // The first file may belong to a hidden group.
  for (const id of ids) {
    const list = document.getElementById(id)?.parentElement;
    if (list) return list;
  }
  return null;
};

export class ActiveDiffFile {
  readonly activeFile = observable.box<string | null>(null);
  private selectedScrollY: number | null = null;
  private stopTracking?: () => void;
  private stopAnchoringJump?: () => void;

  constructor(private readonly isPaged?: () => boolean) {}

  releaseJump() {
    this.stopAnchoringJump?.();
  }

  @actionBound
  selectActiveFile(fileKey: string) {
    // Row navigation can explicitly scroll and reselect the same file.
    if (
      this.activeFile.get() !== fileKey ||
      this.selectedScrollY !== window.scrollY
    )
      this.stopAnchoringJump?.();
    this.selectedScrollY = window.scrollY;
    this.activeFile.set(fileKey);
  }

  @actionBound
  jumpToFile(fileKey: string) {
    this.stopAnchoringJump?.();
    if (
      this.isPaged?.() &&
      !document.getElementById(getDiffFileElementId(fileKey))
    ) {
      // The requested article is mounted by the selection change.
      this.selectActiveFile(fileKey);
      const frame = requestAnimationFrame(() => {
        this.stopAnchoringJump = undefined;
        if (this.activeFile.get() === fileKey) this.finishJump(fileKey);
      });
      this.stopAnchoringJump = () => {
        cancelAnimationFrame(frame);
        this.stopAnchoringJump = undefined;
      };
      return;
    }
    this.finishJump(fileKey);
  }

  private finishJump(fileKey: string) {
    if (!scrollToDiffFile(fileKey)) return;
    this.selectActiveFile(fileKey);

    const file = document.getElementById(getDiffFileElementId(fileKey));
    const list = file?.parentElement;
    if (!file || !list || typeof ResizeObserver === 'undefined') return;

    let offset = getDiffFileScrollOffset(file);
    const align = () => {
      const { top, bottom, height } = file.getBoundingClientRect();
      if (!file.isConnected || !height) {
        stop();
        return;
      }
      const scrollY = window.scrollY;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      // A shrinking document can clamp scrollY without any user input.
      if (scrollY !== Math.min(this.selectedScrollY ?? scrollY, maxScroll)) {
        if (top > ACTIVE_FILE_MARKER_PX || bottom <= ACTIVE_FILE_MARKER_PX) {
          stop();
          return;
        }
        // Keep the new reading position when scrolling within the same file.
        offset = top;
      }
      const target = Math.max(0, Math.min(scrollY + top - offset, maxScroll));
      if (Math.abs(target - scrollY) >= 1)
        window.scrollTo({ top: target, behavior: 'instant' });
      this.selectedScrollY = window.scrollY;
    };
    // Late patches can change the layout well after the initial jump.
    const observer = new ResizeObserver(align);
    const onScroll = () => {
      if (window.scrollY !== this.selectedScrollY) align();
    };
    const stop = () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      this.stopAnchoringJump = undefined;
    };
    this.stopAnchoringJump = stop;
    window.addEventListener('scroll', onScroll, { passive: true });
    observer.observe(file, { box: 'border-box' });
    observer.observe(list, { box: 'border-box' });
  }

  track(changes: ReviewFileChange[]) {
    this.stopTracking?.();
    this.stopTracking = undefined;
    if (!changes.length) {
      this.stopAnchoringJump?.();
      this.selectedScrollY = null;
      this.activeFile.set(null);
      return;
    }

    const keysById = new Map(
      changes.map((change) => {
        const key = getReviewFileKey(change);
        return [getDiffFileElementId(key), key];
      }),
    );
    const activeKey = this.activeFile.get();
    if (
      !this.stopAnchoringJump ||
      !activeKey ||
      !keysById.has(getDiffFileElementId(activeKey))
    ) {
      this.stopAnchoringJump?.();
      this.selectedScrollY = null;
    }
    let frame: number | null = null;
    let list: HTMLElement | null = null;
    let files: DiffFileAnchor[] | null = null;

    const sync = action(() => {
      frame = null;
      if (!list?.isConnected) {
        observer.disconnect();
        files = null;
        list = findDiffList(keysById.keys());
        if (!list) {
          scheduleSync();
          return;
        }
        observer.observe(list, { childList: true });
      }

      if (!files) {
        files = [];
        const hideReviewed = list.querySelector(
          ':scope > [data-diff-reviewed-stack]:not([open])',
        );
        for (const element of list.querySelectorAll<HTMLElement>(
          hideReviewed
            ? ':scope > article:not([data-diff-in-reviewed-stack])'
            : ':scope > article',
        )) {
          const key = keysById.get(element.id);
          if (key) files.push({ key, element });
        }
      }

      // A jump can be clamped at the bottom. Keep the clicked file selected until the page moves.
      if (
        window.scrollY === this.selectedScrollY &&
        files.some(({ key }) => key === this.activeFile.get())
      )
        return;
      this.selectedScrollY = null;
      this.activeFile.set(files.length ? getActiveDiffFileKey(files) : null);
    });

    const scheduleSync = () => {
      frame ??= requestAnimationFrame(sync);
    };
    const invalidateAnchors = () => {
      files = null;
      scheduleSync();
    };
    const observer = new MutationObserver(invalidateAnchors);
    const onToggle = (event: Event) => {
      if (
        event.target instanceof HTMLDetailsElement &&
        event.target.hasAttribute('data-diff-reviewed-stack')
      )
        invalidateAnchors();
    };

    scheduleSync();
    window.addEventListener('toggle', onToggle, true);
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync);

    this.stopTracking = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('toggle', onToggle, true);
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
    };
  }

  dispose() {
    this.stopAnchoringJump?.();
    this.stopTracking?.();
    this.stopTracking = undefined;
  }
}
