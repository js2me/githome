import { observable, reaction } from '@xmob/core';
import { afterEach, expect, it, vi } from 'vitest';
import { getDiffFileKey } from '@/shared/lib/diff/diff-search';
import type { Globals } from '@/shared/model/globals';

afterEach(() => vi.unstubAllGlobals());

it('updates the open tree and diff together when a hidden custom group changes', async () => {
  vi.resetModules();
  const stored: Record<string, string> = {
    'githome:changes-file-tree:group-by-category': 'true',
    'githome:changes-file-tree:groups': JSON.stringify([
      { id: 'custom:api', name: 'API', patterns: ['^src/api/'] },
    ]),
  };
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored[key] ?? null,
    setItem: (key: string, value: string) => {
      stored[key] = value;
    },
  });

  const { CodeReviewVM } = await import('./vm');
  const { ChangesFileTreeVM } = await import(
    '@/shared/ui/changes-file-tree/model/vm'
  );
  const { reviewFileGroups } = await import(
    '@/shared/lib/file-tree/grouping/preferences'
  );
  const apiFile = 'src/api/client.ts';
  const schema = 'schema.graphql';
  const changes = [apiFile, schema].map((path) => ({
    old_path: path,
    new_path: path,
    diff: '',
    new_file: false,
    renamed_file: false,
    deleted_file: false,
  }));
  const review = new CodeReviewVM({} as Globals, {
    id: 'custom-group-review',
    payload: {
      diff: {
        changes,
        discussions: [],
        canComment: false,
        isSubmittingComment: false,
        submitCommentError: null,
        onAddComment: async () => false,
        onClearSubmitError: vi.fn(),
      },
    },
  });
  const tree = new ChangesFileTreeVM({} as Globals, {
    id: 'custom-group-review-tree',
    payload: {
      changes,
      activeFile: observable.box(null),
      onSelectFile: vi.fn(),
      hiddenCategories: review.hiddenCategories,
      onToggleCategory: review.fileTreeState.toggleCategory,
    },
  });

  const visibleAndHidden = () => ({
    visible: tree.rows.flatMap(({ node }) =>
      node.type === 'file' ? [node.path] : [],
    ),
    hidden: [...(review.hiddenFileKeys ?? [])],
  });
  const seen = vi.fn();
  const stop = reaction(visibleAndHidden, seen);
  try {
    review.fileTreeState.toggleCategory('custom:api');
    expect(visibleAndHidden()).toEqual({
      visible: [schema],
      hidden: [getDiffFileKey(apiFile, apiFile)],
    });

    reviewFileGroups.save('API', ['\\.graphql$'], 'custom:api');
    expect(visibleAndHidden()).toEqual({
      visible: [apiFile],
      hidden: [getDiffFileKey(schema, schema)],
    });
    expect(seen).toHaveBeenCalledTimes(2);
  } finally {
    stop();
  }
});
