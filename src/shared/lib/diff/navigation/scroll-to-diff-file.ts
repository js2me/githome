import { getDiffFileElementId } from '@/shared/lib/diff/diff-search';

export type DiffRevealRow =
  | { attribute: 'data-diff-row-id' | 'data-review-draft'; value: string }
  | undefined;

const revealers = new WeakMap<HTMLElement, (row?: DiffRevealRow) => void>();

export const registerDiffFileReveal = (
  file: HTMLElement,
  reveal: (row?: DiffRevealRow) => void,
) => {
  revealers.set(file, reveal);
  return () => revealers.delete(file);
};

export const revealDiffFileElement = (
  element: HTMLElement,
  row?: DiffRevealRow,
) => {
  if (element.hasAttribute('data-diff-in-reviewed-stack')) {
    const stack = element.parentElement?.querySelector<HTMLDetailsElement>(
      ':scope > [data-diff-reviewed-stack]',
    );
    if (stack) stack.open = true;
  }
  revealers.get(element)?.(row);
  return element;
};

export const revealDiffFile = (fileKey: string) => {
  const element = document.getElementById(getDiffFileElementId(fileKey));
  return element && revealDiffFileElement(element);
};

export const getDiffFileScrollOffset = (element: HTMLElement) =>
  parseFloat(getComputedStyle(element).scrollMarginTop) || 16;

export const scrollToDiffFile = (fileKey: string) => {
  const element = revealDiffFile(fileKey);
  if (!element) return false;

  const offset = getDiffFileScrollOffset(element);
  const top = element.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: 'instant' });
  return true;
};
