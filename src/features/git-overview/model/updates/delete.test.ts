import { afterEach, expect, it, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { fetchCachedProject } from '@/shared/api/gitlab/queries/projects/cache';
import { parseLocalRemote } from '@/shared/lib/local-copies/remote';
import type { GitSnapshot, LocalSyncApi } from '@/shared/lib/local-copies/sync';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { CopyRow } from '../overview';
import { GitOverviewVM } from '../vm';

vi.mock('@/shared/api/gitlab/queries/projects/cache', () => ({
  fetchCachedProject: vi.fn(),
}));
vi.mock('@/shared/lib/query/connectivity', () => ({
  isOnline: vi.fn(() => true),
}));

const project = {
  id: 77,
  name: 'demo',
  path_with_namespace: 'team/demo',
  web_url: 'https://git.example.org/team/demo',
  default_branch: 'main',
};
const fork = {
  ...project,
  id: 88,
  path_with_namespace: 'alice/demo',
  forked_from_project: { id: project.id },
};
function fixture(tracksFork = false) {
  const account = {
    id: 'work',
    gitlabUrl: 'https://git.example.org',
    gitToken: 'fixture',
    credentialsRevision: 'v1',
  };
  const settings = { activeConnection: account };
  const entry = {
    id: 'copy',
    connectionId: account.id,
    projectId: project.id,
    path: '/work/demo',
  };
  const tracking = { remote: tracksFork ? 'fork' : 'origin', branch: 'main' };
  const checkout = {
    entry,
    head: 'abc',
    branch: 'main',
    tracking,
    remotes: [
      parseLocalRemote('origin', project.web_url)!,
      parseLocalRemote('fork', 'https://git.example.org/alice/demo.git')!,
    ],
  };
  const snapshot: GitSnapshot = {
    checkout,
    dirty: false,
    latest: 'abc Initial',
    upstream: { ahead: 0, behind: 0, incoming: [], sha: 'abc' },
    branches: [
      { name: 'topic', sha: 'aaa', merged: true, latest: 'aaa Merged' },
    ],
  };
  const row: CopyRow = {
    entry,
    snapshot,
    defaultBranch: 'main',
    projectDefaultBranch: 'main',
    sourceProjectId: tracksFork ? fork.id : project.id,
    fetched: 'now',
  };
  const operation = {
    kind: 'delete',
    branch: 'topic',
    sha: 'aaa',
    expected: checkout,
  } as const;
  const sync = vi.fn<LocalSyncApi['sync']>(async (_, op) => ({
    ok: true,
    value: op.kind === 'delete' ? { ...snapshot, branches: [] } : snapshot,
  }));
  vi.stubGlobal('window', {
    githomeDesktop: { localCopies: { entries: vi.fn(), sync } },
  });
  const request = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', request);
  vi.mocked(fetchCachedProject).mockResolvedValue(project);
  const vm = new GitOverviewVM(
    { stores: { settings } } as unknown as Workspace,
    {
      id: 'local-overview',
      payload: {},
    },
  );
  vm.rows = [row];
  const remove = async () => {
    vm.confirm({ kind: 'branch', row: vm.rows[0], operation });
    await vm.accept();
    return vm.rows[0];
  };
  return { account, request, sync, remove, operation, vm, snapshot };
}

function copies(snapshot: GitSnapshot) {
  return Array.from({ length: 8 }, (_, i) => {
    const entry = {
      ...snapshot.checkout.entry,
      id: String(i),
      path: `/work/${i}`,
    };
    return {
      entry,
      snapshot: { ...snapshot, checkout: { ...snapshot.checkout, entry } },
    };
  });
}

function prepareCleanup() {
  const state = fixture();
  const { vm, snapshot } = state;
  snapshot.checkout.head = snapshot.upstream!.sha = 'a'.repeat(40);
  snapshot.branches = ['first', 'second'].map((name, i) => ({
    ...snapshot.branches[0],
    name,
    sha: String(i + 1).repeat(40),
  }));
  vm.openCleanup();
  vm.cleanup!.toggleVisible(true);
  vm.cleanup!.preview();
  expect(vm.cleanup?.total).toBe(2);
  return state;
}

it.each(['credentials', 'default'])(
  'invalidates cleanup before the first delete when the %s changes',
  async (change) => {
    const { vm, request, sync, account } = prepareCleanup();
    request.mockImplementation(async () => {
      if (change === 'credentials') account.credentialsRevision = 'changed';
      return Response.json(
        change === 'default'
          ? { ...project, default_branch: 'release' }
          : project,
      );
    });
    await vm.removeMerged();
    expect(sync).not.toHaveBeenCalled();
    expect(vm.cleanup?.removed).toBe(0);
    expect(vm.cleanup?.results.size).toBe(1);
    expect(vm.rows[0].fetched).toBeUndefined();
    expect(vm.rows[0].error).toBeTruthy();
  },
);

it('rechecks the default for every branch and stops when it changes mid-cleanup', async () => {
  const { vm, snapshot, request, sync } = prepareCleanup();
  request
    .mockResolvedValueOnce(Response.json(project))
    .mockResolvedValueOnce(
      Response.json({ ...project, default_branch: 'second' }),
    );
  sync.mockResolvedValueOnce({
    ok: true,
    value: { ...snapshot, branches: snapshot.branches.slice(1) },
  });
  await vm.removeMerged();
  expect(request).toHaveBeenCalledTimes(2);
  expect(sync).toHaveBeenCalledExactlyOnceWith(
    'copy',
    expect.objectContaining({
      branch: 'first',
      syncedHead: snapshot.checkout.head,
      kind: 'delete',
    }),
  );
  expect(vm.cleanup?.removed).toBe(1);
  expect(vm.cleanup?.results.size).toBe(2);
  expect(vm.rows[0].fetched).toBeUndefined();
  expect(vm.rows[0].error).toBeTruthy();
  expect(vm.rows[0].snapshot?.branches[0].name).toBe('second');
});

it('drops the server check after a reported success with the branch still on disk', async () => {
  const { vm, snapshot, request, sync } = prepareCleanup();
  request.mockResolvedValueOnce(Response.json(project));
  sync.mockResolvedValueOnce({ ok: true, value: snapshot });
  await vm.removeMerged();
  expect(sync).toHaveBeenCalledOnce();
  expect(vm.cleanup?.removed).toBe(0);
  expect(vm.cleanup?.results.size).toBe(1);
  expect(vm.rows[0].fetched).toBeUndefined();
  expect(vm.rows[0].error).toBeTruthy();
  expect(vm.mergedCount).toBe(0);
});

afterEach(() => {
  expect(fetchCachedProject).not.toHaveBeenCalled();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each(['topic', '', null, undefined])(
  'blocks deletion for protected or unknown default %s',
  async (branch) => {
    const { request, sync, remove } = fixture();
    request.mockResolvedValue(
      Response.json({ ...project, default_branch: branch }),
    );
    expect((await remove()).error).toBeTruthy();
    expect(sync).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  },
);

it('rechecks the tracked fork and saves its current default after successful deletion', async () => {
  const { request, sync, remove, operation } = fixture(true);
  request
    .mockResolvedValueOnce(Response.json(project))
    .mockResolvedValueOnce(
      Response.json({ ...fork, default_branch: 'release' }),
    );
  const result = await remove();
  expect(request.mock.calls).toEqual(
    ['77', 'alice%2Fdemo'].map((id) => [
      expect.stringMatching(new RegExp(`/projects/${id}$`)),
      expect.objectContaining({
        cache: 'no-store',
        headers: expect.objectContaining({ 'PRIVATE-TOKEN': 'fixture' }),
        signal: expect.any(AbortSignal),
      }),
    ]),
  );
  expect(sync).toHaveBeenCalledExactlyOnceWith('copy', operation);
  expect(result).toMatchObject({
    defaultBranch: 'release',
    projectDefaultBranch: 'main',
    sourceProjectId: fork.id,
    fetched: 'now',
  });
  expect(result.error).toBeUndefined();
});

it('binds the server check to the source project and rejects a replacement at the same path', async () => {
  const { request, sync, remove, vm, snapshot } = fixture(true);
  request
    .mockResolvedValueOnce(Response.json(project))
    .mockResolvedValueOnce(Response.json(fork));
  vm.rows = [{ entry: snapshot.checkout.entry, snapshot }];
  await vm.run(vm.rows);
  expect(vm.rows[0].sourceProjectId).toBe(fork.id);
  expect(request).toHaveBeenCalledTimes(2);
  request.mockClear();
  sync.mockClear();
  request
    .mockResolvedValueOnce(Response.json(project))
    .mockResolvedValueOnce(Response.json({ ...fork, id: 99 }));
  expect((await remove()).error).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(2);
  expect(sync).not.toHaveBeenCalled();
});

it.each([
  { ...fork, default_branch: 'topic' },
  { ...fork, forked_from_project: null },
  { ...fork, path_with_namespace: 'bob/demo' },
])(
  'refuses to delete after a fork default, identity, relationship or path changes',
  async (changed) => {
    const { request, sync, remove } = fixture(true);
    request
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json(changed));
    expect((await remove()).error).toBeTruthy();
    expect(sync).not.toHaveBeenCalled();
  },
);

it('does not consult saved projects while offline', async () => {
  const { request, sync, remove } = fixture();
  vi.mocked(isOnline).mockReturnValueOnce(false);
  expect((await remove()).error).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
});

it('rejects network failure during a fork check even if saved data allows deletion', async () => {
  const { request, sync, remove } = fixture(true);
  request
    .mockResolvedValueOnce(Response.json(project))
    .mockRejectedValueOnce(new TypeError('Offline'));
  expect((await remove()).error).toBeTruthy();
  expect(sync).not.toHaveBeenCalled();
});

it('rejects a change of credentials while checking the project', async () => {
  const { request, account, sync, remove } = fixture();
  request.mockImplementation(async () => {
    account.credentialsRevision = 'v2';
    return Response.json(project);
  });
  expect((await remove()).error).toBeTruthy();
  expect(sync).not.toHaveBeenCalled();
});

it.each(['topic', undefined, null])(
  'protects the parent default %s when tracking a fork',
  async (name) => {
    const { request, sync, remove } = fixture(true);
    request
      .mockResolvedValueOnce(
        Response.json({ ...project, default_branch: name }),
      )
      .mockResolvedValueOnce(
        Response.json({ ...fork, default_branch: 'release' }),
      );
    expect((await remove()).error).toBeTruthy();
    expect(sync).not.toHaveBeenCalled();
  },
);

it('performs a live check once per project per batch, including queued copies', async () => {
  const { request, sync, vm, snapshot } = fixture(true);
  vm.rows = copies(snapshot);
  request.mockImplementation(async (url) =>
    Response.json(String(url).endsWith('/77') ? project : fork),
  );
  sync.mockImplementation(async (id) => ({
    ok: true,
    value: vm.rows[Number(id)].snapshot!,
  }));
  for (const i of [1, 2]) {
    await vm.run(vm.rows);
    expect(sync).toHaveBeenCalledTimes(i * 8);
    expect(request).toHaveBeenCalledTimes(i * 2);
    expect(
      vm.rows.every((row) => row.fetched && row.sourceProjectId === fork.id),
    ).toBe(true);
  }
  for (const [, options] of request.mock.calls)
    expect(options?.cache).toBe('no-store');
});

it('rejects a replaced project path and refuses to sync after access loss', async () => {
  const { request, sync, vm } = fixture();
  request
    .mockResolvedValueOnce(
      Response.json({ ...project, path_with_namespace: 'moved/demo' }),
    )
    .mockResolvedValueOnce(Response.json({ ...project, id: 301 }))
    .mockResolvedValueOnce(
      Response.json({ message: 'Access denied' }, { status: 403 }),
    )
    .mockRejectedValueOnce(new TypeError('offline'));
  for (const i of [2, 3, 4]) {
    await vm.run(vm.rows);
    expect(vm.rows[0].error).toBeTruthy();
    expect(vm.rows[0].fetched).toBeUndefined();
    expect(sync).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(i);
  }
});

it('does not send project or fetch requests for absent remotes or stale local paths', async () => {
  const { request, sync, vm, snapshot } = fixture();
  const remotes = snapshot.checkout.remotes;
  snapshot.checkout.remotes = [];
  await vm.run(vm.rows);
  snapshot.checkout.remotes = remotes;
  vm.rows[0].entry = { ...vm.rows[0].entry, path: '/work/replaced' };
  await vm.run(vm.rows);
  expect(vm.rows[0].error).toBeTruthy();
  expect(sync).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it('stops queued checks on credential changes, including copies sharing a project request', async () => {
  const { request, sync, vm, account, snapshot } = fixture();
  vm.rows = copies(snapshot);
  request.mockImplementation(async () => {
    account.credentialsRevision = 'changed';
    return Response.json(project);
  });
  await vm.run(vm.rows);
  expect(request).toHaveBeenCalledOnce();
  expect(sync).not.toHaveBeenCalled();
  expect(vm.rows.every((row) => row.error && !row.fetched)).toBe(true);
});

it('reports the unavailable tracking branch and clears previous server verification', async () => {
  const { request, sync, vm } = fixture();
  request.mockResolvedValueOnce(Response.json(project));
  sync.mockResolvedValueOnce({ ok: false, error: 'gitFailed' });
  await vm.run(vm.rows);
  expect(vm.rows[0].error).toContain('origin/main');
  expect(vm.rows[0].fetched).toBeUndefined();
  expect(vm.rows[0].defaultBranch).toBeUndefined();
  expect(vm.updatable).toEqual([]);
});
