const DRAFT_SELECTOR = '[data-review-draft]';
const INPUT_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

interface Anchor {
  fileId: string;
  fileTop: number;
  targetTop: number;
  target?: {
    attribute: 'data-diff-row-id' | 'data-review-draft';
    value: string;
  };
}

interface Position {
  pageTop: number;
  treeTop: number;
  anchor?: Anchor;
}

const nearestVisibleFile = (list: Element, marker: number) => {
  let nearest: HTMLElement | undefined;
  let distance = Infinity;
  for (const file of list.querySelectorAll<HTMLElement>(
    ':scope > article[id]',
  )) {
    const rect = file.getBoundingClientRect();
    if (!rect.height || rect.bottom <= 0) continue;
    if (rect.top >= window.innerHeight) break;
    const gap = Math.max(rect.top - marker, marker - rect.bottom, 0);
    if (gap >= distance) continue;
    nearest = file;
    distance = gap;
    if (!gap) break;
  }
  return nearest;
};

const captureAnchor = (workspace: HTMLElement): Anchor | undefined => {
  const list = workspace.querySelector('.git-diff');
  if (!list) return;
  const bounds = list.getBoundingClientRect();
  const top = Math.max(
    0,
    workspace.querySelector('.mr-files-inner')?.getBoundingClientRect().top ??
      0,
  );
  const marker = Math.min(window.innerHeight - 1, top + 80);
  const editor = Array.from(list.querySelectorAll(DRAFT_SELECTOR)).find(
    (element) => {
      const rect = element.getBoundingClientRect();
      return (
        rect.height > 0 && rect.bottom > marker && rect.top < window.innerHeight
      );
    },
  );
  const element =
    editor ?? document.elementFromPoint(bounds.left + bounds.width / 2, marker);
  if (bounds.bottom <= marker || bounds.top >= window.innerHeight) return;
  const underMarker = element?.closest<HTMLElement>(
    'article[id^="diff-file-"]',
  );
  const file =
    underMarker?.parentElement === list
      ? underMarker
      : nearestVisibleFile(list, marker);
  if (!file) return;

  const target =
    editor ??
    (file === underMarker ? element?.closest('[data-diff-row-id]') : undefined);
  const attribute = editor ? 'data-review-draft' : 'data-diff-row-id';
  const value = target?.getAttribute(attribute);
  const fileTop = file.getBoundingClientRect().top;
  return {
    fileId: file.id,
    fileTop,
    targetTop: target?.getBoundingClientRect().top ?? fileTop,
    target: value ? { attribute, value } : undefined,
  };
};

const findAnchorFile = (workspace: HTMLElement, anchor: Anchor) => {
  const file = document.getElementById(anchor.fileId);
  if (!file || !workspace.contains(file)) return null;
  if (file.hasAttribute('data-diff-in-reviewed-stack')) {
    const stack = file.parentElement?.querySelector<HTMLDetailsElement>(
      ':scope > [data-diff-reviewed-stack]',
    );
    if (stack) stack.open = true;
  }
  return file;
};

const scrollToPosition = (workspace: HTMLElement, saved: Position) => {
  const { anchor } = saved;
  const file = anchor && findAnchorFile(workspace, anchor);
  if (anchor && !file) return false;

  let top = saved.pageTop;
  let anchorReady = true;
  if (anchor && file) {
    const target =
      anchor.target &&
      file.querySelector(
        `[${anchor.target.attribute}="${CSS.escape(anchor.target.value)}"]`,
      );
    const element = target || file;
    top =
      window.scrollY +
      element.getBoundingClientRect().top -
      (target ? anchor.targetTop : anchor.fileTop);
    anchorReady = !anchor.target || Boolean(target);
  }
  const tree = workspace.querySelector<HTMLElement>('.changes-file-tree__nav');
  if (tree && Math.abs(tree.scrollTop - saved.treeTop) > 1)
    tree.scrollTop = saved.treeTop;
  if (Math.abs(top - window.scrollY) > 1)
    window.scrollTo({ top, behavior: 'instant' });
  const treeReady =
    saved.treeTop === 0 ||
    Boolean(tree && Math.abs(tree.scrollTop - saved.treeTop) <= 1);
  return anchorReady && treeReady && Math.abs(top - window.scrollY) <= 1;
};

export class ReviewTabScroll {
  private workspace?: HTMLElement;
  private position?: Position;
  private stop?: () => void;
  private restoring = false;
  private restoreOnReturn = false;

  constructor(
    private readonly setTreeRestoring: (restoring: boolean) => void,
  ) {}

  private remember() {
    const workspace = this.workspace;
    if (!workspace?.isConnected || this.restoring) return;
    this.position = {
      pageTop: window.scrollY,
      treeTop:
        workspace.querySelector('.changes-file-tree__nav')?.scrollTop ?? 0,
      anchor: captureAnchor(workspace),
    };
  }

  rememberForSwitch() {
    this.remember();
    this.restoreOnReturn = true;
  }

  attach(workspace: HTMLElement | null, restore: boolean) {
    this.stop?.();
    this.stop = undefined;
    this.workspace = workspace ?? undefined;
    if (!workspace) return;

    const controller = new AbortController();
    const options = { capture: true, passive: true, signal: controller.signal };
    // Do not override file deep links or navigation such as returning from Files.
    const saved = restore && this.restoreOnReturn ? this.position : undefined;
    this.restoreOnReturn = false;
    let frame = 0;
    const stopRestore = () => {
      cancelAnimationFrame(frame);
      this.restoring = false;
      this.setTreeRestoring(false);
    };
    for (const type of INPUT_EVENTS)
      window.addEventListener(type, stopRestore, options);
    this.stop = () => {
      controller.abort();
      stopRestore();
    };

    if (saved && (saved.pageTop || saved.treeTop || saved.anchor)) {
      this.restoring = true;
      this.setTreeRestoring(true);
      const deadline = performance.now() + 3_000;
      let readySince: number | undefined;
      const restoreFrame = (now: number) => {
        if (scrollToPosition(workspace, saved)) readySince ??= now;
        else readySince = undefined;
        // Allow virtual rows and deferred diff bodies to settle.
        if (
          now < deadline &&
          (readySince === undefined || now - readySince < 350)
        ) {
          frame = requestAnimationFrame(restoreFrame);
        } else {
          if (saved.anchor && !findAnchorFile(workspace, saved.anchor)) {
            window.scrollTo({ top: saved.pageTop, behavior: 'instant' });
          }
          stopRestore();
        }
      };
      frame = requestAnimationFrame(restoreFrame);
    }
  }
}
