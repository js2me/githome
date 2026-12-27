import { autorun, observable, runInAction } from '@xmob/core';
import { describe, expect, it, vi } from 'vitest';
import { fontMetricsRevision } from '@/shared/lib/typography/model/font-metrics';
import {
  buildChangesTree,
  buildGroupedChangesTree,
} from './build-changes-tree';
import { estimateChangesFileTreeWidth } from './changes-file-tree-width';

const change = (path: string, diff = '') => ({
  old_path: path,
  new_path: path,
  diff,
  new_file: false,
  renamed_file: false,
  deleted_file: false,
});

const width = (
  tree: ReturnType<typeof buildChangesTree>,
  comments: ReadonlySet<string> = new Set(),
) =>
  estimateChangesFileTreeWidth(
    tree,
    'Search',
    comments,
    (name) => name,
    (text) => text.length * 7,
  );

describe('changes file tree width', () => {
  it('includes long compressed paths even below folders', () => {
    const flat = buildChangesTree([change('index.ts')]);
    const nested = buildChangesTree([
      change('packages/observability/features/alerts/model/index.ts'),
      change('README.md'),
    ]);
    expect(width(nested)).toBeGreaterThan(width(flat) + 150);
  });

  it('includes group indentation, change stats and discussion icons', () => {
    const path = 'update-observability-dashboard.test.ts';
    const plain = buildChangesTree([change(path)]);
    const withStats = buildChangesTree([
      change(path, '@@ -1 +1 @@\n-before\n+after'),
    ]);
    const grouped = buildGroupedChangesTree([
      change(path, '@@ -1 +1 @@\n-before\n+after'),
    ]);
    expect(width(withStats)).toBeGreaterThan(width(plain));
    expect(width(withStats, new Set([`${path}\0${path}`]))).toBe(
      width(withStats) + 20,
    );
    expect(width(grouped)).toBe(width(withStats) + 16);
  });
});

it('stops measuring once the pane cap is reached', () => {
  const paths = ['a'.repeat(120), 'b'.repeat(120), 'c'.repeat(120)];
  const tree = buildChangesTree(paths.map((path) => change(path)));
  const measured: string[] = [];
  const estimate = estimateChangesFileTreeWidth(
    tree,
    'Search',
    new Set(),
    (category) => category,
    (text) => {
      measured.push(text);
      return text.length * 8;
    },
    361,
  );
  expect(estimate).toBe(361);
  expect(measured).toEqual(['Search', paths[0]]);
});

it('shares text widths across pages only while the font metrics stay current', () => {
  const measureText = vi.fn((text: string) => ({ width: text.length * 8 }));
  const style = vi.fn(() => ({ getPropertyValue: () => 'TestFont' }));
  vi.stubGlobal('getComputedStyle', style);
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => ({ measureText }) }),
  });
  const pages = observable.box(1);
  const measure = () => {
    const paths = ['one.ts', 'two.ts'].slice(0, pages.get());
    return estimateChangesFileTreeWidth(
      buildChangesTree(paths.map((path) => change(path))),
      'Search',
      new Set(),
      (category) => category,
    );
  };
  const stop = autorun(() => {
    measure();
  });
  try {
    expect(measureText).toHaveBeenCalledTimes(2);
    runInAction(() => pages.set(2));
    expect(style).toHaveBeenCalledOnce();
    expect(measureText).toHaveBeenCalledTimes(3);
    runInAction(() => fontMetricsRevision.set(fontMetricsRevision.get() + 1));
    expect(style).toHaveBeenCalledTimes(2);
    expect(measureText).toHaveBeenCalledTimes(6);
    stop();
    measure();
    expect(measureText).toHaveBeenCalledTimes(9);
  } finally {
    stop();
    vi.unstubAllGlobals();
  }
});
