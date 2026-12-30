import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type GitLabDiscussionDC, gitlabApi } from '@/shared/api/gitlab';
import { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import {
  readLocalReview,
  writeLocalReview,
} from '@/shared/lib/reviewed-files/gitlab/local';
import {
  reviewSyncEnabled,
  setReviewSync,
} from '@/shared/lib/reviewed-files/gitlab/privacy';
import {
  formatReviewedFiles,
  readReviewNote,
} from '@/shared/lib/reviewed-files/note';
import { connectionsKey } from '@/shared/lib/storage';
import type { MrInfoModel, MrInfoModelParams } from '../../mr-info';
import { ReviewedFiles } from './reviewed-files';

const account = {
  id: 'account',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'personal-secret',
};
const other = { ...account, id: 'account-2', gitToken: 'other-secret' };
const activity = {
  openedAt: '2026-12-01T10:30:00.000Z',
  seen: [456, 12],
} as const;
const change = {
  old_path: 'a.ts',
  new_path: 'a.ts',
  deleted_file: false,
  new_file: false,
  renamed_file: false,
  diff: '',
};
const file = {
  path: change.new_path,
  commit: 'head',
  fingerprint: 'a'.repeat(64),
};
const scope = JSON.stringify([account.id, account.gitlabUrl, null, 77, 7, 21]);
const localPrefix = 'githome:gitlab-review-local:';
const syncKey = 'githome:gitlab-review-sync';
const data = new Map<string, string>();
const controllers: AbortController[] = [];
let settings: SettingsStore;
let events: EventTarget;

beforeEach(() => {
  vi.useFakeTimers();
  events = new EventTarget();
  vi.stubGlobal('addEventListener', events.addEventListener.bind(events));
  vi.stubGlobal('removeEventListener', events.removeEventListener.bind(events));
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  });
  connectionsKey.value = { items: [account, other], activeId: account.id };
  settings = new SettingsStore();
  vi.spyOn(gitlabApi, 'getMergeRequestDiscussions').mockResolvedValue([]);
  vi.spyOn(gitlabApi, 'saveMergeRequestNote').mockImplementation(
    async (_connection, _project, _iid, body, id) => ({
      id: id ?? 1000,
      body,
      created_at: '',
      updated_at: '',
      author: { id: 21 },
    }),
  );
});
afterEach(() => {
  for (const controller of controllers.splice(0)) controller.abort();
  vi.restoreAllMocks();
  setReviewSync(account, false);
  setReviewSync(other, false);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  data.clear();
});

function open({
  user = 21,
  project = 77,
  iid = 7,
  discussions = [] as GitLabDiscussionDC[],
} = {}) {
  const controller = new AbortController();
  controllers.push(controller);
  const info = {
    currentUserId: user,
    mergeRequestDiscussions: discussions,
    mergeRequestDiscussionsQuery: {
      data: discussions,
      hasNextPage: false,
      error: null,
      invalidate: vi.fn(async () => {}),
    },
  } as unknown as MrInfoModel;
  const review = new ReviewedFiles(info, {
    globals: { stores: { settings } },
    params: () => ({ project: { id: project }, mergeRequestIid: iid }),
    abortSignal: controller.signal,
  } as unknown as MrInfoModelParams);
  const mark = (reviewed = true) =>
    review.setReviewed(change, 'head', 'base', reviewed, file.fingerprint);
  return { review, mark, close: () => controller.abort() };
}

it('keeps opened time, read position and file marks private per connection, user, project and MR', async () => {
  const { review, mark, close } = open();
  review.saveActivity(activity, review.syncSignal);
  mark();
  close();
  await vi.runAllTimersAsync();
  expect(readLocalReview(scope)).toEqual({ activity, files: [file] });
  expect(open().review.files.get(file.path)).toEqual(file);
  for (const target of [{ user: 22 }, { project: 78 }, { iid: 8 }])
    expect(open(target).review.files.size).toBe(0);
  settings.setActiveConnection(other.id);
  expect(open().review.files.size).toBe(0);
  expect(
    JSON.stringify([...data].filter(([key]) => key.startsWith(localPrefix))),
  ).not.toContain(account.gitToken);
  expect(gitlabApi.saveMergeRequestNote).not.toHaveBeenCalled();
  expect(gitlabApi.getMergeRequestDiscussions).not.toHaveBeenCalled();
});

it('uses only my previous note until my first local edit, including an empty file list', async () => {
  const discussions = [21, 22].map((id) => ({
    id: String(id),
    individual_note: true,
    notes: [
      {
        id,
        author: { id },
        created_at: '',
        updated_at: '',
        body: formatReviewedFiles(
          id === 21 ? [file] : [],
          activity,
          '✅ private message',
        ),
      },
    ],
  }));
  const { review, mark } = open({ discussions });
  expect(review.files.get(file.path)).toEqual(file);
  mark(false);
  await vi.runAllTimersAsync();
  expect(open({ discussions }).review.files.size).toBe(0);
  expect(readLocalReview(scope)).toEqual({ files: [], activity });
  expect(data.get(localPrefix + scope)).not.toContain('private message');
  expect(gitlabApi.saveMergeRequestNote).not.toHaveBeenCalled();
});

it('keeps prior local activity separate from the first new synced file', async () => {
  const { review, mark } = open();
  const openedWith = review.syncSignal;
  review.saveActivity(activity, openedWith);
  mark();
  await vi.runAllTimersAsync();
  expect(setReviewSync(account, true)).toBe(true);
  expect(reviewSyncEnabled(other)).toBe(false);
  expect(reviewSyncEnabled({ ...account, credentialsRevision: 'fresh' })).toBe(
    false,
  );
  expect(data.get(syncKey)).not.toContain(account.gitToken);
  review.saveActivity(activity, openedWith);
  await vi.runAllTimersAsync();
  expect(review.files.size).toBe(0);
  expect(gitlabApi.saveMergeRequestNote).not.toHaveBeenCalled();
  review.setReviewed(
    { ...change, new_path: 'b.ts' },
    'head',
    'base',
    true,
    file.fingerprint,
  );
  await vi.runAllTimersAsync();
  const [[, , , body]] = vi.mocked(gitlabApi.saveMergeRequestNote).mock.calls;
  expect(readReviewNote(body)).toMatchObject({
    files: [{ ...file, path: 'b.ts' }],
    activity: {},
  });
  expect(body).not.toContain(activity.openedAt);
  expect(body).not.toContain('"s":');
  setReviewSync(account, false);
  expect([...review.files.keys()]).toEqual([file.path]);
});

it('revokes a queued publication across MR close, opt-out and immediate opt-in', async () => {
  setReviewSync(account, true);
  const { review, mark, close } = open();
  const previous = review.syncSignal;
  review.saveActivity(activity, previous);
  mark();
  close();
  setReviewSync(account, false);
  setReviewSync(account, true);
  expect(previous?.aborted).toBe(true);
  await vi.runAllTimersAsync();
  expect(gitlabApi.saveMergeRequestNote).not.toHaveBeenCalled();
  const fresh = open().review;
  fresh.saveActivity(activity, fresh.syncSignal);
  await vi.runAllTimersAsync();
  expect(gitlabApi.saveMergeRequestNote).toHaveBeenCalledOnce();
});

it('honors a different window disabling publication while a note lookup is in flight', async () => {
  setReviewSync(account, true);
  const { review, mark } = open();
  const lookup = Promise.withResolvers<GitLabDiscussionDC[]>();
  vi.mocked(gitlabApi.getMergeRequestDiscussions).mockReturnValue(
    lookup.promise,
  );
  const signal = review.syncSignal;
  mark();
  await vi.advanceTimersByTimeAsync(301);
  expect(gitlabApi.getMergeRequestDiscussions).toHaveBeenCalledOnce();
  localStorage.removeItem(syncKey);
  events.dispatchEvent(
    Object.assign(new Event('storage'), {
      key: syncKey,
      storageArea: localStorage,
    }),
  );
  expect(signal?.aborted).toBe(true);
  lookup.resolve([]);
  await vi.runAllTimersAsync();
  expect(gitlabApi.saveMergeRequestNote).not.toHaveBeenCalled();
});

it('stops this account even if the browser refuses to persist an opt-out', async () => {
  setReviewSync(account, true);
  setReviewSync(other, true);
  const { mark } = open();
  mark();
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new Error('quota');
  });
  expect(setReviewSync(account, false)).toBe(false);
  expect(reviewSyncEnabled(account)).toBe(false);
  expect(reviewSyncEnabled(other)).toBe(true);
  await vi.runAllTimersAsync();
  expect(gitlabApi.saveMergeRequestNote).not.toHaveBeenCalled();
});

it.each(['remove', 'rotate'])(
  'purges only its own records on %s and ignores a late fingerprint',
  async (action) => {
    writeLocalReview(scope, undefined, { activity });
    const otherScope = JSON.stringify([
      other.id,
      other.gitlabUrl,
      null,
      77,
      7,
      21,
    ]);
    writeLocalReview(otherScope, undefined, { activity });
    setReviewSync(other, true);
    const { review } = open();
    const slow = Promise.withResolvers<string>();
    vi.spyOn(review, 'fingerprint').mockReturnValue(slow.promise);
    review.setReviewed(change, 'head', 'base', true);
    setReviewSync(account, true);
    if (action === 'remove') settings.removeConnection(account.id);
    else settings.updateConnection(account.id, account.gitlabUrl, 'new-token');
    slow.resolve(file.fingerprint);
    await vi.runAllTimersAsync();
    expect(readLocalReview(scope)).toBeUndefined();
    expect(readLocalReview(otherScope)?.activity).toEqual(activity);
    expect(reviewSyncEnabled(account)).toBe(false);
    expect(reviewSyncEnabled(other)).toBe(true);
    expect(open().review.files.size).toBe(0);
    expect(gitlabApi.saveMergeRequestNote).not.toHaveBeenCalled();
  },
);

it('keeps the last local click, ignores superseded failures and reports an unavailable file', async () => {
  const { review, mark } = open();
  const slow = Promise.withResolvers<string>();
  const loader = vi
    .spyOn(review, 'fingerprint')
    .mockReturnValueOnce(slow.promise);
  review.setReviewed(change, 'head', 'base', true);
  expect(review.pendingStatus(file.path, 'head', 'base')).toBe(true);
  mark(false);
  slow.reject(new Error('old'));
  await vi.runAllTimersAsync();
  expect(review.pendingStatus(file.path, 'head', 'base')).toBeUndefined();
  expect(review.error).toBeNull();
  expect(review.files.size).toBe(0);
  loader.mockRejectedValueOnce(new Error('cannot read file'));
  review.setReviewed(change, 'head', 'base', true);
  await vi.runAllTimersAsync();
  expect(review.error?.path).toBe(file.path);
  mark();
  await vi.runAllTimersAsync();
  expect(review.error).toBeNull();
  expect(review.files.get(file.path)).toEqual(file);
});

it('bounds the local cache by age, count and size without deleting unrelated keys or a prior successful mark', () => {
  localStorage.setItem('githome:unrelated', 'keep');
  for (let id = 0; id < 129; id++) {
    vi.setSystemTime(1000 + id);
    writeLocalReview(`mr-${id}`, undefined, { activity });
  }
  expect(readLocalReview('mr-0')).toBeUndefined();
  expect(readLocalReview('mr-1')?.activity).toEqual(activity);
  expect(
    [...data.keys()].filter((key) => key.startsWith(localPrefix)),
  ).toHaveLength(128);
  const giant = { ...file, path: 'x'.repeat(1024 * 1024) };
  expect(() =>
    writeLocalReview('mr-1', undefined, { path: giant.path, file: giant }),
  ).toThrow();
  expect(readLocalReview('mr-1')?.activity).toEqual(activity);
  expect(localStorage.getItem('githome:unrelated')).toBe('keep');
});

it('never falls back to a public comment when local storage is full', async () => {
  const { review, mark } = open();
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new Error('full');
  });
  mark();
  await vi.runAllTimersAsync();
  expect(review.error?.path).toBe(file.path);
  expect(review.files.size).toBe(0);
  expect(gitlabApi.saveMergeRequestNote).not.toHaveBeenCalled();
});
