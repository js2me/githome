import { Capacitor } from '@capacitor/core';
import { onlineManager } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { Globals } from '@/shared/model/globals';
import { type GitlabAvatarPayload, GitlabAvatarVM } from './vm';

const first: GitLabConnection = {
  id: 'a',
  gitlabUrl: 'https://git.test',
  gitToken: 'token-a',
};
const second: GitLabConnection = {
  id: 'b',
  gitlabUrl: 'https://other.test/gitlab',
  gitToken: 'token-b',
};
const globals = {
  stores: { settings: { activeConnection: first } },
} as Globals;
const fetchMock = vi.fn<typeof fetch>();
let model: GitlabAvatarVM;

const mount = (payload: Partial<GitlabAvatarPayload>) => {
  model = new GitlabAvatarVM(globals, {
    id: 'avatar',
    payload: { avatarUrl: '/uploads/avatar.png', name: 'Account', ...payload },
  });
  model.mount();
};

beforeEach(() => {
  queryClient.mount();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  model?.unmount();
  queryClient.unmount();
  queryClient.clear();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('GitLab account avatars', () => {
  it('resolves a relative public avatar against its GitLab instance in web builds', () => {
    vi.stubEnv('DEV', false);
    mount({ avatarUrl: 'uploads/avatar.png', connection: second });
    expect(model.displaySrc).toBe(
      'https://other.test/gitlab/uploads/avatar.png',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tries a private web avatar only on the same origin using the chosen account', async () => {
    vi.stubEnv('DEV', false);
    fetchMock.mockResolvedValueOnce(new Response(new Blob(['avatar'])));
    mount({ connection: second });
    expect(model.displaySrc).toBe('https://other.test/uploads/avatar.png');
    model.handleImageError();
    await vi.waitFor(() => expect(model.displaySrc).toMatch(/^blob:/));
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      headers: { 'PRIVATE-TOKEN': 'token-b' },
      redirect: 'error',
    });
  });

  it('loads a CDN image directly and never passes GitLab credentials to it', () => {
    mount({
      avatarUrl: '//cdn.test/photo.png?private_token=secret&size=40',
      connection: second,
    });
    expect(model.displaySrc).toBe('https://cdn.test/photo.png?size=40');
    model.handleImageError();
    expect(model.displaySrc).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("aborts the previous account's request even if both accounts use the same image path", async () => {
    vi.stubEnv('DEV', true);
    let finishFirst!: (response: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    );
    fetchMock.mockResolvedValueOnce(
      new Response('unavailable', { status: 403 }),
    );
    mount({});
    const firstRequest = fetchMock.mock.calls[0];
    expect(firstRequest[1]?.headers).toMatchObject({
      'PRIVATE-TOKEN': 'token-a',
    });
    model.setPayload({ ...model.payload, connection: second });
    expect(firstRequest[1]?.signal?.aborted).toBe(true);
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({
      'PRIVATE-TOKEN': 'token-b',
    });
    finishFirst(new Response('stale avatar'));
    await vi.waitFor(() =>
      expect(model.displaySrc).toBe('https://other.test/uploads/avatar.png'),
    );
    model.handleImageError();
    expect(model.displaySrc).toBeNull();
  });

  it('strips a token embedded in the URL before an anonymous image retry', async () => {
    vi.stubEnv('DEV', false);
    fetchMock.mockRejectedValueOnce(new TypeError('CORS'));
    mount({ avatarUrl: '/uploads/avatar.png?private_token=secret&size=20' });
    await vi.waitFor(() =>
      expect(model.displaySrc).toBe(
        'https://git.test/uploads/avatar.png?size=20',
      ),
    );
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('secret');
    model.handleImageError();
    expect(model.displaySrc).toBeNull();
  });
});

it('shares GitLab avatars on Android and shows them again without a connection', async () => {
  vi.stubEnv('DEV', false);
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
  fetchMock.mockResolvedValueOnce(
    new Response(new Blob(['photo'], { type: 'image/png' })),
  );
  mount({});
  await vi.waitFor(() => expect(model.displaySrc).toMatch(/^blob:/));
  const previous = model.displaySrc;
  model.unmount();
  onlineManager.setOnline(false);
  mount({});
  expect(model.displaySrc).toMatch(/^blob:/);
  expect(model.displaySrc).not.toBe(previous);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('reloads a failed GitLab avatar when connectivity returns without remounting', async () => {
  vi.stubEnv('DEV', true);
  fetchMock
    .mockResolvedValueOnce(
      new Response('<html>sign in</html>', {
        headers: { 'Content-Type': 'text/html' },
      }),
    )
    .mockResolvedValueOnce(new Response(new Blob(['photo'])));
  mount({});
  await vi.waitFor(() =>
    expect(model.displaySrc).toBe('https://git.test/uploads/avatar.png'),
  );
  model.handleImageError();
  expect(model.displaySrc).toBeNull();
  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  await vi.waitFor(() => expect(model.displaySrc).toMatch(/^blob:/));
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('retries a failed public image once and on reconnect without sending credentials', () => {
  vi.useFakeTimers();
  const avatarUrl = 'https://cdn.test/avatar.png';
  mount({ avatarUrl });
  model.handleImageError();
  vi.advanceTimersByTime(5000);
  expect(model.displaySrc).toBe(avatarUrl);
  model.handleImageError();
  vi.advanceTimersByTime(60000);
  expect(model.displaySrc).toBeNull();
  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  expect(model.displaySrc).toBe(avatarUrl);
  expect(fetchMock).not.toHaveBeenCalled();
});
