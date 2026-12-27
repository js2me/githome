import { computed } from '@xmob/core';
import {
  fontMetricsRevision,
  readFontFamilies,
} from '@/shared/lib/typography/model/font-metrics';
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
// The MR can arrive in multiple pages. Share measurements until a font
// changes or the last tree stops observing this computed value.
const treeMetrics = computed(() => {
  fontMetricsRevision.get();
  const fonts = readFontFamilies();
  const widths = new Map<string, number>();
  let context: CanvasRenderingContext2D | null = null;
  const measure: MeasureText = (text, font) => {
    const key = `${font}\0${text}`;
    const cached = widths.get(key);
    if (cached !== undefined) return cached;
    if (!context && typeof document !== 'undefined') {
      context = document.createElement('canvas').getContext('2d');
    }
    if (!context) return Array.from(text).length * 7.5;
    context.font = font;
    const width = context.measureText(text).width;
    if (widths.size < 4096) widths.set(key, width);
    return width;
  };
  return { ...fonts, measure };
});

export const estimateChangesFileTreeWidth = (
  tree: ChangesTreeNode[],
  searchPlaceholder: string,
  fileKeysWithDiscussions: ReadonlySet<string>,
  groupName: (category: ChangeFileCategory) => string,
  measureText?: MeasureText,
  limit = Infinity,
): number => {
  const { sans, mono, measure: defaultMeasure } = treeMetrics.get();
  const measure = measureText ?? defaultMeasure;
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
