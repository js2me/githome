import type { ChangesTreeNode } from './build-changes-tree';
import type { ChangeFileCategory } from './change-file-category';

const LABEL_FONT =
  '13px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const GROUP_FONT = `600 ${LABEL_FONT}`;
const STATS_FONT =
  '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const GUTTER = 12;
const INDENT = 16;
const GAP = 6;
const ICON_WIDTH = 16;
const STATUS_WIDTH = 14;
const ROW_PADDING = 16;
const GROUP_CONTROLS_WIDTH = 72;

type MeasureText = (text: string, font: string) => number;
let measureContext: CanvasRenderingContext2D | null = null;

const measureText: MeasureText = (text, font) => {
  if (!measureContext && typeof document !== 'undefined') {
    measureContext = document.createElement('canvas').getContext('2d');
  }
  if (!measureContext) return Array.from(text).length * 7.5;
  measureContext.font = font;
  return measureContext.measureText(text).width;
};

export const estimateChangesFileTreeWidth = (
  tree: ChangesTreeNode[],
  searchPlaceholder: string,
  fileKeysWithDiscussions: ReadonlySet<string>,
  groupName: (category: ChangeFileCategory) => string,
  measure: MeasureText = measureText,
  limit = Infinity,
): number => {
  let max = measure(searchPlaceholder, LABEL_FONT) + 48;

  const walk = (nodes: ChangesTreeNode[], depth: number) => {
    for (const node of nodes) {
      if (Math.ceil(max + GUTTER) >= limit) return;
      if (node.type === 'folder' && node.category) {
        max = Math.max(
          max,
          measure(groupName(node.category), GROUP_FONT) + GROUP_CONTROLS_WIDTH,
        );
        walk(node.children, depth + 1);
        continue;
      }

      let width =
        depth * INDENT +
        ROW_PADDING +
        ICON_WIDTH +
        GAP +
        measure(node.name, LABEL_FONT);
      if (node.type === 'folder') {
        walk(node.children, depth + 1);
      } else {
        width += GAP + STATUS_WIDTH;
        if (fileKeysWithDiscussions.has(node.id)) width += GAP + STATUS_WIDTH;
        if (node.additions)
          width += GAP + measure(`+${node.additions}`, STATS_FONT);
        if (node.deletions)
          width += GAP + measure(`−${node.deletions}`, STATS_FONT);
      }
      max = Math.max(max, width);
    }
  };

  walk(tree, 0);
  return Math.min(limit, Math.ceil(max + GUTTER));
};
