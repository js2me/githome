import type { ElementEvent } from '@/shared/lib/solid/dom';
// Map rendered text back to UTF-16 offsets, even when search or word diff
// splits a single identifier across multiple spans.
export function symbolAt(event: ElementEvent<MouseEvent, Element>) {
  const target = event.target as HTMLElement;
  const code = target.closest<HTMLElement>(
    'code[data-nav-line],code[data-source-line-code]',
  );
  if (!code) return;
  const { clientX: x, clientY: y } = event;
  const caret = document.caretPositionFromPoint?.(x, y);
  const fallback = caret ? null : document.caretRangeFromPoint?.(x, y);
  const node = caret?.offsetNode ?? fallback?.startContainer;
  if (!node || !code.contains(node)) return;
  const prefix = document.createRange();
  prefix.selectNodeContents(code);
  prefix.setEnd(node, caret?.offset ?? fallback!.startOffset);
  const offset = prefix.toString().length;
  const text = code.textContent ?? '';
  const match = Array.from(
    text.matchAll(/[$_\p{ID_Start}][$\p{ID_Continue}]*/gu),
  ).find((m) => m.index <= offset && m.index + m[0].length >= offset);
  if (!match) return;
  const range = document.createRange();
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  let start = match.index,
    end = start + match[0].length;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (start >= 0 && start < length) range.setStart(node, start);
    if (end <= length) {
      range.setEnd(node, end);
      break;
    }
    start -= length;
    end -= length;
  }
  if (
    !Array.from(range.getClientRects()).some(
      (rect) =>
        rect.left <= x && rect.right >= x && rect.top <= y && rect.bottom >= y,
    )
  )
    return;
  const old = code.dataset.navSide === 'old';
  const parent = code.closest<HTMLElement>('[data-nav-path]');
  const path = old ? parent?.dataset.navOldPath : parent?.dataset.navPath;
  const line = Number(code.dataset.navLine ?? code.dataset.sourceLineCode);
  if (!path || !line) return;
  return {
    old,
    path,
    line,
    column: match.index,
    range,
    code,
  };
}
