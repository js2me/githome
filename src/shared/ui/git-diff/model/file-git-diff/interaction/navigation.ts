import type { Virtualizer } from '@tanstack/react-virtual';
import { actionBound, observable, reaction } from 'mobx';
import { createRef } from 'yummies/mobx';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import type { DiffRevealRow } from '@/shared/lib/diff/navigation/scroll-to-diff-file';
import type { FileGitDiff } from '..';

export class FileGitDiffNavigation {
  @observable accessor scrollMargin = 0;
  private restoringRow?: string;
  private pendingSearchRow?: string;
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
          if (lineKey && (previous || !this.file.draft.lineBody)) {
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
      const pending = this.pendingSearchRow;
      this.pendingSearchRow = undefined;
      const searchFrame = pending
        ? requestAnimationFrame(() => this.scrollToRow(pending))
        : 0;
      this.stopBody = () => {
        stopScroll();
        stopMeasuring?.();
        cancelAnimationFrame(scrollFrame);
        cancelAnimationFrame(searchFrame);
      };
    },
  });

  constructor(private readonly file: FileGitDiff) {
    this.stopSearchUpdates = reaction(
      () => [file.expand.expandState, file.expand.fileCacheVersion] as const,
      () => file.parent.invalidateSearch(),
    );
  }

  getViewportRef(virtualizer: Virtualizer<Window, HTMLDivElement>) {
    let ref = this.viewportRefs.get(virtualizer);
    if (!ref) {
      ref = (element) => {
        this.virtualizer = element ? virtualizer : undefined;
        this.bodyRef(element);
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
          ':scope > div > [data-index]',
        )) {
          virtualizer.measureElement(row);
        }
      });
    };
    const stop = reaction(
      () => [codeFontSizeKey.value, wrapSourceCodeKey.value] as const,
      remeasure,
      { fireImmediately: true },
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

  @actionBound private setMargin(top: number) {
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
      this.pendingSearchRow = rowId;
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

  dispose() {
    this.stopSearchUpdates();
    this.stopBody?.();
    this.stopBody = undefined;
    this.virtualizer = undefined;
  }
}
