import { action, actionBound, observable } from 'mobx';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  getDiffFileElementId,
  getDiffFileKey,
} from '@/shared/lib/diff/diff-search';
import { scrollToDiffFile } from '@/shared/lib/diff/navigation/scroll-to-diff-file';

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
  private stopSettlingJump?: () => void;

  @actionBound
  selectActiveFile(fileKey: string) {
    this.selectedScrollY = window.scrollY;
    this.activeFile.set(fileKey);
  }

  @actionBound
  jumpToFile(fileKey: string) {
    this.stopSettlingJump?.();
    if (!scrollToDiffFile(fileKey)) return;
    this.selectActiveFile(fileKey);

    const file = document.getElementById(getDiffFileElementId(fileKey));
    const list = file?.parentElement;
    if (!file || !list || typeof ResizeObserver === 'undefined') return;

    // Nearby deferred diffs can resize just after a jump. Keep the file aligned
    // while they mount, without overriding any subsequent user scroll.
    const observer = new ResizeObserver(() => {
      if (
        !file.isConnected ||
        this.activeFile.get() !== fileKey ||
        this.selectedScrollY !== window.scrollY
      ) {
        stop();
        return;
      }
      scrollToDiffFile(fileKey);
      this.selectedScrollY = window.scrollY;
    });
    const stop = () => {
      observer.disconnect();
      clearTimeout(timeout);
      this.stopSettlingJump = undefined;
    };
    const timeout = setTimeout(stop, 300);
    this.stopSettlingJump = stop;
    observer.observe(list);
  }

  track(changes: ReviewFileChange[]) {
    this.dispose();
    this.selectedScrollY = null;
    if (!changes.length) {
      this.activeFile.set(null);
      return;
    }

    const keysById = new Map(
      changes.map(({ old_path, new_path }) => {
        const key = getDiffFileKey(old_path, new_path);
        return [getDiffFileElementId(key), key];
      }),
    );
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
    this.stopSettlingJump?.();
    this.stopTracking?.();
    this.stopTracking = undefined;
  }
}
