import { onlineManager } from '@tanstack/query-core';
import { afterEach, expect, it, vi } from 'vitest';
import { localCopiesApi } from '@/shared/lib/local-copies/platform';
import type {
  LocalDiscovery,
  LocalSyncApi,
} from '@/shared/lib/local-copies/sync';
import type {
  LocalCheckout,
  LocalCopiesApi,
} from '@/shared/lib/local-copies/types';
import type { GitOverviewVM } from '../vm';
import { CopyPicker } from './state';

vi.mock('@/shared/lib/local-copies/platform', () => ({
  localCopiesApi: vi.fn(),
}));

const success = <T>(value: T) => ({ ok: true as const, value });
const remote = 'https://git.example.org';

function copy(id: string, name = id, origin = remote): LocalCheckout {
  return {
    entry: { id, path: `/work/${id}`, projectId: 0, connectionId: 'test' },
    head: 'abcd',
    branch: 'main',
    tracking: null,
    remotes: [
      {
        name: 'origin',
        transport: 'web',
        host: new URL(origin).host,
        origin,
        path: `team/${name}`,
      },
    ],
  };
}

function setup(
  checkouts = [
    copy('known'),
    copy('private', 'internal', 'https://elsewhere.example'),
    copy('web', 'client'),
    copy('web-2', 'client'),
    copy('service'),
    copy('missing'),
  ],
) {
  const account = {
    id: 'test',
    provider: 'gitlab',
    gitlabUrl: remote,
    gitToken: 'fixture',
    credentialsRevision: 'old',
  };
  const source: LocalDiscovery = {
    root: '/work',
    checkouts,
    skipped: 2,
    limited: false,
  };
  const api = {
    findCopies: vi
      .fn<LocalSyncApi['findCopies']>()
      .mockResolvedValue(success(source)),
    pickCopies: vi
      .fn<LocalSyncApi['pickCopies']>()
      .mockResolvedValue(success(checkouts)),
    registerCopy: vi.fn<LocalSyncApi['registerCopy']>(
      async (id, projectId, connectionId) =>
        success({ ...copy(id).entry, projectId, connectionId }),
    ),
  };
  vi.mocked(localCopiesApi).mockReturnValue(api as unknown as LocalCopiesApi);
  const fetch = vi.fn(async (input: string) => {
    const name = decodeURIComponent(String(input).split('/projects/')[1]).split(
      '?',
    )[0];
    if (name === 'team/missing') return Response.json({}, { status: 404 });
    return Response.json({
      id: name === 'team/client' ? 77 : 88,
      path_with_namespace: name,
    });
  });
  vi.stubGlobal('fetch', fetch);
  const controller = new AbortController();
  const overview = {
    abortSignal: controller.signal,
    busy: false,
    globals: { stores: { settings: { activeConnection: account } } },
    rows: [{ entry: { ...copy('known').entry, projectId: 10 } }],
    setFilter: vi.fn(),
    run: vi.fn(),
  };
  const picker = new CopyPicker(overview as unknown as GitOverviewVM);
  return { picker, overview, account, controller, api, fetch };
}

afterEach(() => {
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('selects only new eligible paths and verifies hidden selections once per project', async () => {
  const { picker, api, fetch, overview } = setup();
  await picker.discover();
  expect(api.findCopies).toHaveBeenCalledWith('test');
  expect(fetch).not.toHaveBeenCalled();
  expect(picker.local).toBe(true);
  expect(picker.checked.size).toBe(4);
  picker.toggle('private');
  picker.toggle('known');
  picker.search('SERVICE');
  picker.selectVisible(false);
  picker.search('client');
  expect(picker.selectedCount).toBe(2);
  expect(picker.selected.map((item) => item.id)).toEqual([
    'web',
    'web-2',
    'missing',
  ]);
  await picker.confirm();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(api.registerCopy).not.toHaveBeenCalled();
  expect(picker.local).toBe(false);
  expect(picker.query).toBe('');
  expect(picker.matches.map((item) => item.project?.id)).toEqual([
    77,
    77,
    undefined,
  ]);
  picker.back();
  expect(picker.selected.map((item) => item.id)).toEqual([
    'web',
    'web-2',
    'missing',
  ]);
  picker.toggle('missing');
  await picker.confirm();
  expect(fetch).toHaveBeenCalledTimes(3);
  picker.toggle('web');
  await picker.confirm();
  expect(api.registerCopy.mock.calls).toEqual([['web-2', 77, 'test']]);
  expect(picker.hasResult).toBe(false);
  expect(overview.run).toHaveBeenCalledTimes(1);
});

it('keeps a purely local preview usable offline, including empty and cancelled searches', async () => {
  const { picker, api, fetch } = setup([]);
  onlineManager.setOnline(false);
  api.findCopies.mockResolvedValueOnce(success(null));
  await picker.discover();
  expect(picker.hasResult).toBe(false);
  await picker.discover();
  expect(picker.hasResult).toBe(true);
  expect(picker.canConfirm).toBe(false);
  picker.reset();
  api.findCopies.mockResolvedValueOnce(
    success({
      root: '/work',
      checkouts: [copy('one')],
      skipped: 0,
      limited: false,
    }),
  );
  await picker.discover();
  expect(picker.offline).toBe(true);
  await picker.confirm();
  expect(fetch).not.toHaveBeenCalled();
  expect(api.registerCopy).not.toHaveBeenCalled();
  onlineManager.setOnline(true);
  expect(picker.canConfirm).toBe(true);
  picker.selectVisible(false);
  expect(picker.canConfirm).toBe(false);
  picker.reset();
  expect(picker.checked.size).toBe(0);
});

it('blocks lookups when the account was replaced during the native dialog', async () => {
  const { picker, account, api, fetch } = setup();
  const operation = picker.pick();
  account.id = 'someone-else';
  await operation;
  expect(picker.hasResult).toBe(false);
  expect(picker.error).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
  expect(api.registerCopy).not.toHaveBeenCalled();
});

it('stops dispatching queued lookups after a credential change', async () => {
  const { picker, account, api, fetch } = setup(
    Array.from({ length: 10 }, (_, i) => copy(`copy-${i}`)),
  );
  await picker.discover();
  const verification = picker.confirm();
  expect(fetch).toHaveBeenCalledTimes(3);
  account.credentialsRevision = 'new';
  await verification;
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(picker.changed).toBe(true);
  expect(picker.canConfirm).toBe(false);
  expect(picker.error).toBeTruthy();
  expect(api.registerCopy).not.toHaveBeenCalled();
});

it('does not save a verified selection into a different server or an unmounted tab', async () => {
  for (const reason of ['server', 'closed']) {
    const { picker, controller, account, api } = setup([copy('one')]);
    await picker.pick();
    expect(picker.local).toBe(false);
    if (reason === 'server') account.gitlabUrl = 'https://foreign.example';
    else controller.abort();
    await picker.confirm();
    expect(api.registerCopy).not.toHaveBeenCalled();
  }
});

it('keeps only unsaved rows after partial registration and avoids a double submission', async () => {
  const { picker, api, overview } = setup([copy('a'), copy('b')]);
  api.registerCopy
    .mockResolvedValueOnce(success(copy('a').entry))
    .mockResolvedValueOnce({ ok: false, error: 'checkoutChanged' });
  await picker.pick();
  await Promise.all([picker.confirm(), picker.confirm()]);
  expect(api.registerCopy).toHaveBeenCalledTimes(2);
  expect(picker.error).toBeTruthy();
  expect(picker.selected.map((item) => item.id)).toEqual(['b']);
  expect(overview.run).toHaveBeenCalledTimes(1);
  await picker.confirm();
  expect(api.registerCopy.mock.calls.map(([id]) => id)).toEqual([
    'a',
    'b',
    'b',
  ]);
  expect(picker.error).toBe('');
});

it('cancels queued lookups without losing the original selection', async () => {
  const { picker, fetch, api } = setup(
    Array.from({ length: 10 }, (_, index) => copy(`entry-${index}`)),
  );
  await picker.discover();
  const checking = picker.confirm();
  expect(picker.total).toBe(10);
  picker.stop();
  await checking;
  expect(picker.local).toBe(true);
  expect(picker.selected.length).toBe(10);
  expect(picker.error).toBe('');
  expect(picker.stopping).toBe(false);
  expect(picker.canConfirm).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(api.registerCopy).not.toHaveBeenCalled();
});

it('stops after finishing the current registration and keeps pending rows for retry', async () => {
  const { picker, api, overview } = setup([copy('first'), copy('second')]);
  await picker.discover();
  await picker.confirm();
  const saving = picker.confirm();
  expect(picker.total).toBe(2);
  picker.stop();
  await saving;
  expect(picker.error).toBe('');
  expect(picker.registered).toBe(1);
  expect(picker.selected.map((item) => item.id)).toEqual(['second']);
  expect(api.registerCopy).toHaveBeenCalledTimes(1);
  expect(overview.run).toHaveBeenCalledTimes(1);
  await picker.confirm();
  expect(picker.hasResult).toBe(false);
  expect(picker.registered).toBe(0);
  expect(api.registerCopy.mock.calls.map(([id]) => id)).toEqual([
    'first',
    'second',
  ]);
});
