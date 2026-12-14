import { workbenchContentBottom } from '@/shared/ui/workbench/model/mobile-layout';
import { ReviewExposure } from './exposure';

const SAMPLE_MS = 150;
const UNIT_SELECTOR = '[data-diff-review-unit]';
const COMMENT_EDITOR =
  '[data-diff-comment-editing="true"], textarea, [contenteditable="true"]';

export interface AutoReviewTarget {
  source: unknown;
  total: number;
  suppressed: boolean;
  allowAutoReview: () => void;
}

const getVisibleUnits = (file: HTMLElement, top: number, bottom: number) => {
  const header = file.querySelector(':scope > header')?.getBoundingClientRect();
  const readableTop = Math.max(top, header?.bottom ?? top);
  if (readableTop >= bottom) return [];
  const visible: string[] = [];
  for (const unit of file.querySelectorAll<HTMLElement>(UNIT_SELECTOR)) {
    const rect = unit.getBoundingClientRect();
    const overlap =
      Math.min(rect.bottom, bottom) - Math.max(rect.top, readableTop);
    // A wrapped line (or image) can be taller than the available viewport.
    const required = Math.min(rect.height, bottom - readableTop);
    if (required > 0 && overlap >= Math.max(1, required - 2)) {
      const id = unit.dataset.diffReviewUnit;
      if (id) visible.push(id);
    }
  }
  return visible;
};

const isLastVisibleFile = (file: HTMLElement) => {
  for (
    let next = file.nextElementSibling;
    next;
    next = next.nextElementSibling
  ) {
    if (next.matches('article') && next.getClientRects().length) return false;
  }
  return true;
};

export const trackAutoReview = (
  list: HTMLElement,
  getTarget: (file: HTMLElement) => AutoReviewTarget | undefined,
  markReviewed: (file: HTMLElement) => boolean,
) => {
  const observed = new Set<HTMLElement>();
  const visible = new Set<HTMLElement>();
  const ready = new Set<HTMLElement>();
  const exposure = new Map<HTMLElement, ReviewExposure>();

  const forget = (file: HTMLElement) => {
    ready.delete(file);
    exposure.delete(file);
  };
  const pause = () => {
    for (const progress of exposure.values()) progress.pause();
  };

  const intersection = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const file = target as HTMLElement;
      if (!observed.has(file)) continue;
      if (isIntersecting) {
        visible.add(file);
      } else {
        visible.delete(file);
        exposure.get(file)?.leaveViewport();
        const target = getTarget(file);
        if (target?.suppressed && file.getClientRects().length) {
          target.allowAutoReview();
          forget(file);
        }
      }
    }
  });
  const watchFiles = () => {
    for (const file of observed) {
      if (file.parentElement === list) continue;
      intersection.unobserve(file);
      observed.delete(file);
      visible.delete(file);
      forget(file);
    }
    for (const file of list.querySelectorAll<HTMLElement>(':scope > article')) {
      if (observed.has(file)) continue;
      observed.add(file);
      intersection.observe(file);
    }
  };

  const sampleFile = (
    file: HTMLElement,
    now: number,
    bottom: number,
    atPageEnd: boolean,
  ) => {
    const target = getTarget(file);
    if (!target || target.suppressed || !file.getClientRects().length) {
      forget(file);
      return;
    }

    let progress = exposure.get(file);
    if (
      !progress ||
      progress.source !== target.source ||
      progress.total !== target.total
    ) {
      forget(file);
      progress = new ReviewExposure(target.source, target.total);
      exposure.set(file, progress);
    }
    if (file.matches(COMMENT_EDITOR) || file.querySelector(COMMENT_EDITOR)) {
      progress.pause();
      return;
    }

    const top = parseFloat(getComputedStyle(file).scrollMarginTop) || 0;
    const rect = file.getBoundingClientRect();
    const onScreen = rect.bottom > top && rect.top < bottom;
    progress.sample(
      onScreen && !progress.complete ? getVisibleUnits(file, top, bottom) : [],
      now,
    );
    if (!progress.complete) return;
    ready.add(file);

    if (
      progress.finished({
        now,
        movedPast: rect.bottom <= top,
        canFinishInPlace: onScreen && (atPageEnd || isLastVisibleFile(file)),
      }) &&
      markReviewed(file)
    ) {
      forget(file);
    }
  };

  const sample = () => {
    if (
      document.hidden ||
      !document.hasFocus() ||
      document.querySelector('dialog[open]')
    ) {
      pause();
      return;
    }
    if (!visible.size && !ready.size) return;

    const now = performance.now();
    const bottom = workbenchContentBottom();
    const atPageEnd =
      document.documentElement.scrollHeight -
        window.scrollY -
        window.innerHeight <=
      2;
    for (const file of new Set([...visible, ...ready])) {
      sampleFile(file, now, bottom, atPageEnd);
    }
  };

  const mutations = new MutationObserver(watchFiles);
  mutations.observe(list, { childList: true });
  watchFiles();

  const timer = window.setInterval(sample, SAMPLE_MS);
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', pause);
  return () => {
    clearInterval(timer);
    intersection.disconnect();
    mutations.disconnect();
    window.removeEventListener('blur', pause);
    document.removeEventListener('visibilitychange', pause);
  };
};
