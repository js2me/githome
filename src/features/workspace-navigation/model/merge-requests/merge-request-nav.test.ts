import { observable, runInAction } from '@xmob/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavTreeItem } from '@/shared/lib/navigation/nav-tree';
import { WorkspaceTabState } from '../tabs/tab-state';
import type { Workspace } from '../workspace';
import {
  createMergeRequestNavItemId,
  MergeRequestNavAdapter,
  pruneOrphanedMergeRequestItems,
} from './merge-request-nav';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length() {
    return this.values.size;
  }

  clear() {
    this.values.clear();
  }

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  setItem(key: string, value: string) {
    this.values.set(key, String(value));
  }
}

vi.stubGlobal('window', {});
vi.stubGlobal('localStorage', new MemoryStorage());

const { NavTreeStore } = await import('@/shared/lib/navigation/nav-tree');
let store: InstanceType<typeof NavTreeStore>;

const createItem = <Kind extends string, Payload>(
  id: string,
  groupId: string,
  kind: Kind,
  title: string,
  payload: Payload,
): NavTreeItem<Kind, Payload> => ({
  id,
  groupId,
  kind,
  title,
  payload,
});

describe('NavTreeStore', () => {
  let stopNavigation: (() => void) | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    store = new NavTreeStore();
    store.clear();
  });

  afterEach(() => {
    stopNavigation?.();
    stopNavigation = undefined;
    vi.useRealTimers();
    store.clear();
  });

  const createMrNavigation = (iid: number) =>
    new MergeRequestNavAdapter({
      routes: {
        mergeRequest: {
          isOpened: true,
          params: { projectId: '1', mergeRequestIid: String(iid) },
        },
      },
      stores: {
        navTree: store,
        settings: {
          activeId: 'active-connection',
          connections: [{ id: 'active-connection' }],
        },
      },
    } as unknown as Workspace);

  it('starts empty and persists its snapshot', () => {
    expect(store.snapshot).toEqual({ groups: [], items: [] });

    store.upsertGroup({ id: 'repo:1', title: 'group/project' });
    store.upsertItem(
      createItem('mr:1', 'repo:1', 'merge-request', 'Review API', {
        projectId: 1,
        mergeRequestIid: 42,
      }),
    );

    const reloadedStore = new NavTreeStore();
    expect(reloadedStore.snapshot).toEqual(store.snapshot);
    expect(
      JSON.parse(localStorage.getItem('githome:nav-tree') ?? 'null'),
    ).toEqual(store.snapshot);
  });

  it('adds groups and updates an existing group without duplicating it', () => {
    store.upsertGroup({ id: 'repo:1', title: 'group/old-name' });
    store.upsertGroup({ id: 'repo:2', title: 'group/other' });
    store.upsertGroup({ id: 'repo:1', title: 'group/new-name' });

    expect(store.groups).toEqual([
      { id: 'repo:1', title: 'group/new-name' },
      { id: 'repo:2', title: 'group/other' },
    ]);
  });

  it('supports items with different kinds and payloads', () => {
    store.upsertItem(
      createItem('mr:1', 'repo:1', 'merge-request', 'Review API', {
        projectId: 1,
        mergeRequestIid: 42,
      }),
    );
    store.upsertItem(
      createItem('file:1', 'repo:1', 'file', 'package.json', {
        path: 'package.json',
        ref: 'main',
      }),
    );

    expect(store.items).toEqual([
      {
        id: 'mr:1',
        groupId: 'repo:1',
        kind: 'merge-request',
        title: 'Review API',
        payload: { projectId: 1, mergeRequestIid: 42 },
      },
      {
        id: 'file:1',
        groupId: 'repo:1',
        kind: 'file',
        title: 'package.json',
        payload: { path: 'package.json', ref: 'main' },
      },
    ]);
  });

  it('updates an existing item in place instead of adding a duplicate', () => {
    store.upsertItem(
      createItem('item:1', 'group:1', 'merge-request', 'Old title', {
        status: 'open',
      }),
    );
    store.upsertItem(
      createItem('item:2', 'group:1', 'file', 'README', { path: 'README' }),
    );
    store.upsertItem(
      createItem('item:1', 'group:2', 'merge-request', 'Updated title', {
        status: 'merged',
      }),
    );

    expect(store.items).toEqual([
      {
        id: 'item:1',
        groupId: 'group:2',
        kind: 'merge-request',
        title: 'Updated title',
        payload: { status: 'merged' },
      },
      {
        id: 'item:2',
        groupId: 'group:1',
        kind: 'file',
        title: 'README',
        payload: { path: 'README' },
      },
    ]);
  });

  it('removes one item and leaves other items and groups intact', () => {
    store.upsertGroup({ id: 'repo:1', title: 'group/project' });
    store.upsertGroup({ id: 'repo:2', title: 'group/other' });
    store.upsertItem(createItem('item:1', 'repo:1', 'file', 'README', {}));
    store.upsertItem(createItem('item:2', 'repo:2', 'file', 'LICENSE', {}));

    store.removeItem('item:1');

    expect(store.groups).toHaveLength(2);
    expect(store.items.map((item) => item.id)).toEqual(['item:2']);
  });

  it('removes a group and all items that belong to it', () => {
    store.upsertGroup({ id: 'repo:1', title: 'group/project' });
    store.upsertGroup({ id: 'repo:2', title: 'group/other' });
    store.upsertItem(createItem('item:1', 'repo:1', 'file', 'README', {}));
    store.upsertItem(createItem('item:2', 'repo:1', 'merge-request', 'MR', {}));
    store.upsertItem(createItem('item:3', 'repo:2', 'file', 'LICENSE', {}));

    store.removeGroup('repo:1');

    expect(store.groups).toEqual([{ id: 'repo:2', title: 'group/other' }]);
    expect(store.items.map((item) => item.id)).toEqual(['item:3']);
  });

  it('clears all groups and items', () => {
    store.upsertGroup({ id: 'repo:1', title: 'group/project' });
    store.upsertItem(createItem('item:1', 'repo:1', 'file', 'README', {}));

    store.clear();

    expect(store.snapshot).toEqual({ groups: [], items: [] });
  });

  it('keeps the loaded MR and repository titles when restoring an open tab', () => {
    const navigation = createMrNavigation(42);
    navigation.updateDetails('active-connection', 1, 42, {
      title: 'Review API',
      projectPath: 'group/project',
    });
    const snapshot = store.snapshot;

    stopNavigation = navigation.start();

    expect(store.snapshot).toEqual(snapshot);
  });

  it('uses the known repository title for a new MR opened by URL', () => {
    const navigation = createMrNavigation(43);
    navigation.updateDetails('active-connection', 1, 42, {
      title: 'Review API',
      projectPath: 'group/project',
    });

    stopNavigation = navigation.start();

    expect(store.groups).toMatchObject([{ title: 'group/project' }]);
    expect(store.items).toMatchObject([
      { title: 'Review API' },
      {
        title: '',
        payload: { projectPath: 'group/project', mergeRequestIid: 43 },
      },
    ]);
  });

  it('persists one repository avatar for all its tabs and keeps it when details omit it', () => {
    const avatarUrl = 'https://gitlab.example/uploads/project.png';
    const navigation = createMrNavigation(42);
    navigation.updateDetails('active-connection', 1, 42, {
      title: 'Review API',
      projectPath: 'group/project',
      projectAvatarUrl: avatarUrl,
    });
    navigation.updateDetails('active-connection', 1, 43, {
      title: 'Review UI',
      projectPath: 'group/project',
    });
    navigation.updateDetails('other-connection', 1, 42, {
      title: 'Review API elsewhere',
      projectPath: 'other/project',
      projectAvatarUrl: null,
    });

    const reloadedStore = new NavTreeStore();
    expect(reloadedStore.groups).toMatchObject([
      { id: 'repository:active-connection:1', payload: { avatarUrl } },
      { id: 'repository:other-connection:1', payload: { avatarUrl: null } },
    ]);
    expect(reloadedStore.items.map(({ groupId }) => groupId)).toEqual([
      'repository:active-connection:1',
      'repository:active-connection:1',
      'repository:other-connection:1',
    ]);

    navigation.updateDetails('active-connection', 1, 42, {
      title: 'Review API',
      projectAvatarUrl: null,
    });
    expect(store.groups[0]).toMatchObject({ payload: { avatarUrl: null } });
  });

  it('prunes MR items for removed connections without touching other item kinds', () => {
    store.upsertItem(
      createItem('mr:stale', 'repo:stale', 'merge-request', 'Stale MR', {
        connectionId: 'removed-connection',
      }),
    );
    store.upsertItem(
      createItem('mr:active', 'repo:active', 'merge-request', 'Active MR', {
        connectionId: 'active-connection',
      }),
    );
    store.upsertItem(
      createItem('file:1', 'repo:active', 'file', 'README', {
        connectionId: 'removed-connection',
      }),
    );

    pruneOrphanedMergeRequestItems(store, ['active-connection']);

    expect(store.items.map((item) => item.id)).toEqual(['mr:active', 'file:1']);
  });

  it('keeps inactive MR tabs open and does not change their recency on a metadata update', () => {
    const navigation = createMrNavigation(42);
    navigation.updateDetails('active-connection', 1, 41, { title: 'Other MR' });
    const openedAt = Date.now();
    stopNavigation = navigation.start();
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    navigation.updateDetails('active-connection', 1, 41, {
      title: 'New title',
    });
    expect(store.items).toHaveLength(2);
    expect(store.items[0].payload).toMatchObject({ lastOpenedAt: openedAt });
  });

  it.each([
    ['gitlab.test/team', true, 'second'],
    ['https://gitlab.test/other', true, 'first'],
    ['https://other.test/team', true, 'first'],
    ['gitlab.test/team', false, 'first'],
  ] as const)(
    'selects the MR account for %s after manual switch=%s',
    (gitlabUrl, accountSwitch, expected) => {
      const first = { id: 'first', gitlabUrl: 'https://gitlab.test/team/' };
      const second = { id: 'second', gitlabUrl };
      const open = vi.fn();
      const location = { state: undefined };
      const workspace = {
        history: { location },
        routes: {
          home: {
            isOpened: true,
            open: vi.fn((_, options) => {
              location.state = options.state;
            }),
          },
          mergeRequest: { isOpened: false, open },
        },
        stores: {
          navTree: store,
          settings: { activeConnection: second, connections: [first, second] },
        },
        navigation: {},
      } as unknown as Workspace;
      const tabState = new WorkspaceTabState(workspace);
      Object.assign(workspace.navigation, { tabState });
      vi.spyOn(tabState, 'rememberPosition').mockImplementation(() => {});
      const queryFor = vi.spyOn(tabState, 'queryFor');
      const navigation = new MergeRequestNavAdapter(workspace);
      navigation.updateDetails(first.id, 1, 42, { title: 'Review API' });
      const original = store.items[0];
      navigation.reviewSession(original.id).generalDraft = 'private';
      tabState.openHome(second.id, { accountSwitch });
      navigation.select(original);

      expect(open).toHaveBeenCalledWith(
        { projectId: '1', mergeRequestIid: '42' },
        { mergeQuery: false, query: { account: expected } },
      );
      expect(queryFor).toHaveBeenCalledWith(`merge-request:${expected}:1:42`);
      expect(navigation.reviewSession(original.id).generalDraft).toBe(
        'private',
      );
      expect(store.items[0].payload).toMatchObject({ connectionId: first.id });
    },
  );

  it('refreshes the recency timestamp on select and on route navigation', () => {
    const open = vi.fn();
    const route = observable({
      isOpened: false,
      params: { projectId: '1', mergeRequestIid: '42' },
      open,
    });
    const navigation = new MergeRequestNavAdapter({
      routes: { mergeRequest: route },
      navigation: { tabState: { queryFor: () => undefined } },
      stores: {
        navTree: store,
        settings: {
          activeId: 'active-connection',
          connections: [{ id: 'active-connection' }],
        },
      },
    } as unknown as Workspace);
    navigation.updateDetails('active-connection', 1, 42, {
      title: 'Review API',
    });
    stopNavigation = navigation.start();
    vi.advanceTimersByTime(1000);
    navigation.select(store.items[0]);
    expect(open).toHaveBeenCalledWith(
      { projectId: '1', mergeRequestIid: '42' },
      { mergeQuery: false, query: { account: 'active-connection' } },
    );
    expect(store.items[0].payload).toMatchObject({ lastOpenedAt: Date.now() });
    vi.advanceTimersByTime(1000);
    runInAction(() => {
      route.isOpened = true;
    });
    expect(store.items[0].payload).toMatchObject({ lastOpenedAt: Date.now() });
  });

  it('keeps persisted tabs on startup regardless of their age', () => {
    const legacyTab = {
      connectionId: 'active-connection',
      projectId: 1,
      projectPath: 'group/repo',
    };
    const yesterday = Date.now() - 24 * 60 * 60 * 1000;
    for (const [mergeRequestIid, lastOpenedAt] of [
      [41, yesterday],
      [43, undefined],
    ] as const) {
      const payload = { ...legacyTab, mergeRequestIid, lastOpenedAt };
      store.upsertItem(
        createItem(
          createMergeRequestNavItemId(payload),
          'repository:active-connection:1',
          'merge-request',
          'Older MR',
          payload,
        ),
      );
    }
    const navigation = createMrNavigation(42);
    stopNavigation = navigation.start();
    expect(store.items.map(({ payload }) => payload)).toMatchObject([
      { mergeRequestIid: 41, lastOpenedAt: yesterday },
      { mergeRequestIid: 43, lastOpenedAt: Date.now() },
      { mergeRequestIid: 42 },
    ]);
  });
});
