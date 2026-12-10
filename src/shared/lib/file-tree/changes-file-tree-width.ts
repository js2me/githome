import { readFontFamilies } from '@/shared/lib/typography/model/font-metrics';
import type { ChangesTreeNode } from './build-changes-tree';
import type { ChangeFileCategory } from './change-file-category';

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
  const { sans, mono } = readFontFamilies();
  const labelFont = `13px ${sans}`;
  const groupFont = `600 ${labelFont}`;
  const statsFont = `600 12px ${mono}`;
  let max = measure(searchPlaceholder, labelFont) + 48;

  const walk = (nodes: ChangesTreeNode[], depth: number) => {
    for (const node of nodes) {
      if (Math.ceil(max + GUTTER) >= limit) return;
      if (node.type === 'folder' && node.category) {
        max = Math.max(
          max,
          measure(groupName(node.category), groupFont) + GROUP_CONTROLS_WIDTH,
        );
        walk(node.children, depth + 1);
        continue;
      }

      let width =
        depth * INDENT +
        ROW_PADDING +
        ICON_WIDTH +
        GAP +
        measure(node.name, labelFont);
      if (node.type === 'folder') {
        walk(node.children, depth + 1);
      } else {
        width += GAP + STATUS_WIDTH;
        if (fileKeysWithDiscussions.has(node.id)) width += GAP + STATUS_WIDTH;
        if (node.additions)
          width += GAP + measure(`+${node.additions}`, statsFont);
        if (node.deletions)
          width += GAP + measure(`−${node.deletions}`, statsFont);
      }
      max = Math.max(max, width);
    }
  };

  walk(tree, 0);
  return Math.min(limit, Math.ceil(max + GUTTER));
};
