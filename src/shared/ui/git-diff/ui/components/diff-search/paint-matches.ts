import type { TextRange } from '@/shared/lib/diff/diff-search';

const name = 'githome-diff-find';

// Search offsets refer to the full line, including text split across syntax
// tokens and word changes. Matches arrive in ascending, non-overlapping order.
export function paintMatches(code: HTMLElement, matches: TextRange[]) {
  const painted: StaticRange[] = [];
  const clear = () => {
    const layer = CSS.highlights.get(name);
    if (!layer) {
      painted.length = 0;
      return;
    }
    for (const range of painted) layer.delete(range);
    if (!layer.size) CSS.highlights.delete(name);
    painted.length = 0;
  };
  const paint = () => {
    clear();
    const layer = CSS.highlights.get(name) ?? new Highlight();
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode() as Text | null;
    let offset = 0;
    for (const { start, end } of matches) {
      while (node && offset + node.length <= start) {
        offset += node.length;
        node = walker.nextNode() as Text | null;
      }
      if (!node) break;
      const startContainer = node;
      const startOffset = start - offset;
      while (node && offset + node.length < end) {
        offset += node.length;
        node = walker.nextNode() as Text | null;
      }
      if (!node) break;
      const range = new StaticRange({
        startContainer,
        startOffset,
        endContainer: node,
        endOffset: end - offset,
      });
      painted.push(range);
      layer.add(range);
    }
    if (painted.length && !CSS.highlights.has(name))
      CSS.highlights.set(name, layer);
  };

  // The syntax worker can replace the token spans after a match arrives.
  const observer = new MutationObserver(paint);
  observer.observe(code, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  paint();
  return () => {
    observer.disconnect();
    clear();
  };
}
