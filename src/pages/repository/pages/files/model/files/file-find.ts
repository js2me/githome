export function findMatches(text: string, query: string, startLine = 1) {
  const matches: Array<{ start: number; end: number }> = [];
  if (!query.trim()) return { matches, initialIndex: 0 };

  let lineStart = 0;
  for (let line = 1; line < startLine; line++) {
    const newline = text.indexOf('\n', lineStart);
    if (newline < 0) break;
    lineStart = newline + 1;
  }

  const pattern = new RegExp(
    query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    'giu',
  );
  let initialIndex = -1;
  let match = pattern.exec(text);
  while (match) {
    if (initialIndex < 0 && match.index >= lineStart) {
      initialIndex = matches.length;
    }
    matches.push({ start: match.index, end: pattern.lastIndex });
    match = pattern.exec(text);
  }

  return {
    matches,
    initialIndex:
      initialIndex < 0 ? Math.max(0, matches.length - 1) : initialIndex,
  };
}

const sourceLine = '[data-source-line-code]';
const plainSource = '[data-source-code-block]';
const searchableSource = `${sourceLine},${plainSource}`;

export function affectsSourceText(mutation: MutationRecord) {
  const { target, addedNodes, removedNodes } = mutation;
  const container = target instanceof Element ? target : target.parentElement;
  if (container?.closest(searchableSource)) return true;

  // An annotation or editor is a sibling of the source lines, not searchable text.
  const containsSource = (node: Node) =>
    node instanceof Element &&
    (node.matches(searchableSource) || node.querySelector(searchableSource));
  return (
    Array.from(addedNodes).some(containsSource) ||
    Array.from(removedNodes).some(containsSource)
  );
}

export function indexFileText(root: HTMLElement, isMarkdown: boolean) {
  const reviewLines = root.querySelectorAll(sourceLine);
  const content = isMarkdown ? root : root.querySelector(plainSource);
  if (!reviewLines.length && !content) return null;

  const blocks = 'p,li,td,th,pre,blockquote,h1,h2,h3,h4,h5,h6';
  const nodes: Array<{ text: Text; offset: number }> = [];
  const chunks: string[] = [];
  let length = 0;
  let block: Element | null | undefined;

  const newline = () => {
    chunks.push('\n');
    length++;
  };

  const indexNodes = (element: Element) => {
    const walker = root.ownerDocument.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
    );
    for (let next = walker.nextNode(); next; next = walker.nextNode()) {
      const text = next as Text;
      if (!text.length) continue;
      if (isMarkdown && !reviewLines.length) {
        const parent = text.parentElement?.closest(blocks);
        if (nodes.length && parent !== block) newline();
        block = parent;
      }
      nodes.push({ text, offset: length });
      chunks.push(text.data);
      length += text.length;
    }
  };
  if (reviewLines.length) {
    reviewLines.forEach((line, index) => {
      if (index) newline();
      indexNodes(line);
    });
  } else if (content) {
    indexNodes(content);
  }

  return { nodes, text: chunks.join(''), document: root.ownerDocument };
}

export function findTextMatches(
  content: NonNullable<ReturnType<typeof indexFileText>>,
  query: string,
  startLine: number,
) {
  const { nodes, text } = content;
  const { matches, initialIndex } = findMatches(text, query, startLine);
  const seek = (position: number, includeEnd: boolean) => {
    let left = 0;
    let right = nodes.length - 1;
    while (left < right) {
      const middle = (left + right) >>> 1;
      const { offset, text } = nodes[middle];
      const end = offset + text.length;
      if (position < end || (position === end && includeEnd)) right = middle;
      else left = middle + 1;
    }
    const { offset, text } = nodes[left];
    return [
      text,
      Math.max(0, Math.min(text.length, position - offset)),
    ] as const;
  };

  const rangeAt = (index: number) => {
    const { start, end } = matches[index];
    const range = content.document.createRange();
    range.setStart(...seek(start, false));
    range.setEnd(...seek(end, true));
    return range;
  };

  return { count: matches.length, initialIndex, rangeAt };
}

export function scrollToMatch(range: Range) {
  const scrollingElement = document.scrollingElement;
  let parent = range.startContainer.parentElement;
  while (parent && parent !== scrollingElement) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    const scrollX =
      /auto|scroll/.test(overflowX) && parent.scrollWidth > parent.clientWidth;
    const scrollY =
      /auto|scroll/.test(overflowY) &&
      parent.scrollHeight > parent.clientHeight;
    if (scrollX || scrollY) {
      const match = range.getBoundingClientRect();
      const box = parent.getBoundingClientRect();
      if (scrollX && (match.left < box.left || match.right > box.right)) {
        parent.scrollLeft += match.left - box.left - parent.clientWidth / 4;
      }
      if (scrollY && (match.top < box.top || match.bottom > box.bottom)) {
        parent.scrollTop += match.top - box.top - parent.clientHeight / 2;
      }
    }
    parent = parent.parentElement;
  }

  const rect = range.getBoundingClientRect();
  window.scrollBy({
    top:
      rect.top < 85 || rect.bottom > window.innerHeight - 24
        ? rect.top - window.innerHeight / 2
        : 0,
    left:
      rect.left < 0 || rect.right > window.innerWidth
        ? rect.left - window.innerWidth / 4
        : 0,
    behavior: 'instant',
  });
}
