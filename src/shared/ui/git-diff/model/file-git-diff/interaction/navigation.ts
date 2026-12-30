import type { Virtualizer } from '@tanstack/solid-virtual';
import { actionBound, observable, reaction } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import { isDiffFileHeaderRowId } from '@/shared/lib/diff/diff-search';
import {
  type DiffRevealRow,
  scrollToDiffFile,
} from '@/shared/lib/diff/navigation/scroll-to-diff-file';
import { fontMetricsRevision } from '@/shared/lib/typography/model/font-metrics';
import type { FileGitDiff } from '..';
import { DiffRowScroll } from '../scroll/observe-offset';

export class FileGitDiffNavigation {
  readonly rowScroll = new DiffRowScroll();
  @observable accessor scrollMargin: number | undefined;
  private restoringRow?: string;
  private deferredRow?: string;
  private pendingSearchScroll?: { run: () => void; cancel: () => void };
  private virtualizer?: Virtualizer<Window, HTMLDivElement>;
  private readonly viewportRefs = new WeakMap<
    Virtualizer<Window, HTMLDivElement>,
    (element: HTMLDivElement | null) => void
  >();
  private stopBody?: () => void;
  private readonly stopSearchUpdates: () => void;

  readonly bodyRef = createRef<HTMLDivElement>({
    onChange: (element) => {
      this.stopBody?.();
      this.stopBody = undefined;
      if (!element) return;

      const { rows, selection } = this.file;
      rows.watchResolvedThreads();
      let scrollFrame = 0;
      const stopScroll = reaction(
        () => [selection.formKey, rows.commentFormLineKey] as const,
        ([, lineKey], previous) => {
          cancelAnimationFrame(scrollFrame);
          if (lineKey && (previous || !this.file.draft.lineComment.body)) {
            scrollFrame = requestAnimationFrame(() =>
              this.scrollToRow(`comment-form:${lineKey}`),
            );
          }
        },
        { fireImmediately: true },
      );

      let stopMeasuring: (() => void) | undefined;
      if (this.virtualizer) {
        stopMeasuring = this.watchMeasurements(element, this.virtualizer);
      }
      const pending = this.deferredRow;
      this.deferredRow = undefined;
      const rowFrame = pending
        ? requestAnimationFrame(() => this.scrollToRow(pending))
        : 0;
      this.pendingSearchScroll?.run();
      this.stopBody = () => {
        stopScroll();
        stopMeasuring?.();
        cancelAnimationFrame(scrollFrame);
        cancelAnimationFrame(rowFrame);
      };
    },
  });

  constructor(private readonly file: FileGitDiff) {
    this.stopSearchUpdates = reaction(
      () => {
        const { expandState } = file.expand;
        return Object.keys(expandState).length
          ? ([expandState, file.expand.fileCacheVersion] as const)
          : null;
      },
      () => file.parent.invalidateSearch(),
    );
  }

  getViewportRef(virtualizer: Virtualizer<Window, HTMLDivElement>) {
    let ref = this.viewportRefs.get(virtualizer);
    if (!ref) {
      ref = (element) => {
        this.virtualizer = element ? virtualizer : undefined;
        this.bodyRef(element);
        if (!element) this.setMargin(undefined);
      };
      this.viewportRefs.set(virtualizer, ref);
    }
    return ref;
  }

  private watchMeasurements(
    element: HTMLDivElement,
    virtualizer: Virtualizer<Window, HTMLDivElement>,
  ) {
    this.measureMargin();
    const stopTracking = this.file.parent.watchBodyOffset(
      element,
      this.setMargin,
    );

    let frame = 0;
    const remeasure = () => {
      cancelAnimationFrame(frame);
      // Invalidate cached off-screen sizes after the new styles are committed.
      frame = requestAnimationFrame(() => {
        this.measureMargin();
        virtualizer.measure();
        for (const row of element.querySelectorAll<HTMLDivElement>(
          ':scope > div > [data-diff-measure-row]',
        )) {
          virtualizer.measureElement(row);
        }
      });
    };
    const stop = reaction(
      () =>
        [
          codeFontSizeKey.value,
          wrapSourceCodeKey.value,
          fontMetricsRevision.get(),
        ] as const,
      remeasure,
    );
    // Mounted rows can change the intrinsic width without resizing the viewport.
    const scrollViewport = element.closest('.git-diff-body-scroll') ?? element;
    let width = scrollViewport.clientWidth;
    const resize = new ResizeObserver(() => {
      if (scrollViewport.clientWidth === width) return;
      width = scrollViewport.clientWidth;
      remeasure();
    });
    resize.observe(scrollViewport);

    return () => {
      stopTracking();
      stop();
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }

  @actionBound private setMargin(top: number | undefined) {
    this.scrollMargin = top;
  }

  @actionBound private measureMargin() {
    const element = this.bodyRef.current;
    if (element)
      this.scrollMargin = element.getBoundingClientRect().top + window.scrollY;
  }

  @actionBound setActive() {
    this.file.parent.payload.onActiveFileChange?.(this.file.meta.fileKey);
  }

  restoreRow(row: NonNullable<DiffRevealRow>) {
    const rowId =
      row.attribute === 'data-diff-row-id'
        ? row.value
        : row.value === 'line'
          ? this.file.rows.commentForm?.id
          : undefined;
    if (!rowId || rowId === this.restoringRow) return;
    if (
      this.bodyRef.current?.querySelector(
        `[data-diff-row-id="${CSS.escape(rowId)}"]`,
      )
    )
      return;
    this.restoringRow = rowId;
    this.scrollToRow(rowId);
  }

  @actionBound scrollToRow(rowId: string) {
    if (!this.bodyRef.current) {
      this.deferredRow = rowId;
      this.file.viewport.reveal();
      return;
    }
    const element = this.bodyRef.current.querySelector(
      `[data-diff-row-id="${CSS.escape(rowId)}"]`,
    );
    if (element) {
      element.scrollIntoView({ block: 'center' });
      return;
    }
    if (this.virtualizer) {
      const index = this.file.rows.indexOfRow(rowId);
      if (index >= 0)
        this.virtualizer.scrollToIndex(index, { align: 'center' });
    }
  }

  scrollToSearchRow(rowId: string, signal?: AbortSignal) {
    this.pendingSearchScroll?.cancel();
    if (signal?.aborted) return;
    if (this.file.parent.pager?.enabled) {
      this.setActive();
      this.file.viewport.reveal();
    }
    const header = isDiffFileHeaderRowId(rowId);
    let frame: number | undefined;
    const cancel = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      signal?.removeEventListener('abort', cancel);
      this.pendingSearchScroll = undefined;
    };
    const run = () => {
      if (frame !== undefined || (!header && !this.bodyRef.current)) return;
      // Wait until the revealed file and its virtualizer have committed.
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (header) {
          cancel();
          if (scrollToDiffFile(this.file.meta.fileKey)) this.setActive();
          return;
        }
        const body = this.bodyRef.current;
        if (!body) return;
        cancel();
        this.scrollToSearchTarget(body, rowId);
      });
    };
    this.pendingSearchScroll = { run, cancel };
    signal?.addEventListener('abort', cancel, { once: true });
    run();
  }

  private scrollToSearchTarget(body: HTMLDivElement, rowId: string) {
    const element = body.querySelector(
      `[data-diff-row-id="${CSS.escape(rowId)}"]`,
    );
    if (element) {
      element.scrollIntoView({ block: 'center', behavior: 'instant' });
    } else {
      const virtualizer = this.virtualizer;
      if (!virtualizer) return;
      const row =
        virtualizer.measurementsCache[this.file.rows.indexOfRow(rowId)];
      if (!row) return;
      // Use the document position of the just-revealed body rather than the
      // virtualizer's possibly stale margin. Don't start a second scroll loop.
      const top =
        body.getBoundingClientRect().top +
        window.scrollY +
        row.start -
        virtualizer.options.scrollMargin +
        (row.size - window.innerHeight) / 2;
      window.scrollTo({ top, behavior: 'instant' });
    }
    this.setActive();
  }

  dispose() {
    this.pendingSearchScroll?.cancel();
    this.stopSearchUpdates();
    this.stopBody?.();
    this.stopBody = undefined;
    this.virtualizer = undefined;
  }
}
