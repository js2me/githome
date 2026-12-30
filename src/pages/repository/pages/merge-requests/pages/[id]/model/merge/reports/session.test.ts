import { onlineManager } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as external from '@/shared/api/gitlab/endpoints/merge-requests/reports/external';
import * as train from '@/shared/api/gitlab/endpoints/merge-requests/reports/train';
import type { MrInfoModel } from '../../mr-info';
import { MergeReports } from './session';

const failed: external.ExternalCheck = {
  id: 1,
  name: 'Policy',
  status: 'failed',
};
const pending: external.ExternalCheck = {
  id: 2,
  name: 'Window',
  status: 'pending',
};
const first = { items: [failed, pending], canRetry: true };
let controller: AbortController;

beforeEach(() => {
  vi.useFakeTimers();
  controller = new AbortController();
  vi.spyOn(external, 'loadExternal').mockResolvedValue(first);
  vi.spyOn(external, 'retryExternal').mockResolvedValue(undefined);
  vi.spyOn(train, 'loadTrain').mockResolvedValue({ index: -1, ordered: [] });
});

afterEach(() => {
  controller.abort();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function session() {
  const head = observable.box('a'.repeat(40));
  const account = observable.box('first');
  const enabled = observable.box(true);
  const invalidate = vi.fn();
  const info = {
    get mergeContext() {
      return {
        connection: { id: account.get(), gitlabUrl: 'https://gitlab.test/' },
        project: { id: 7, path_with_namespace: 'team/repo' },
        mergeRequestIid: 2,
      };
    },
    get mergeRequestDetail() {
      return {
        id: 42,
        iid: 2,
        project_id: 7,
        state: 'opened',
        target_branch: 'main',
        source_branch: 'topic',
        sha: head.get(),
        diff_refs: {
          head_sha: head.get(),
          base_sha: 'base',
          start_sha: 'start',
        },
      };
    },
    canReviewCurrentHead: true,
    actionInProgress: null,
  } as unknown as MrInfoModel;
  const reports = new MergeReports(
    info,
    controller.signal,
    () => ({ train: true, external: enabled.get() }),
    invalidate,
  );
  const change = {
    head: () => runInAction(() => head.set('b'.repeat(40))),
    account: () => runInAction(() => account.set('second')),
    access: () => runInAction(() => enabled.set(false)),
    offline: () => onlineManager.setOnline(false),
    unmount: () => controller.abort(),
  };
  return { reports, change, invalidate };
}
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

it('does no background work while collapsed, offline, or after an empty train', async () => {
  const { reports } = session();
  onlineManager.setOnline(false);
  reports.toggle('panel', 'external');
  reports.toggle('dialog', 'train');
  await tick(30000);
  onlineManager.setOnline(true);
  await tick(30000);
  expect(external.loadExternal).not.toHaveBeenCalled();
  expect(train.loadTrain).not.toHaveBeenCalled();
  reports.toggle('panel', 'train');
  await tick(30000);
  expect(train.loadTrain).toHaveBeenCalledOnce();
  reports.close('panel');
  await reports.refresh();
  expect(train.loadTrain).toHaveBeenCalledOnce();
});

it('polls only pending checks and pauses while hidden or awaiting confirmation', async () => {
  const document = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('document', document);
  const { reports } = session();
  reports.toggle('dialog', 'external');
  await tick(9999);
  expect(external.loadExternal).toHaveBeenCalledOnce();
  await tick(1);
  expect(external.loadExternal).toHaveBeenCalledTimes(2);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  await tick(30000);
  expect(external.loadExternal).toHaveBeenCalledTimes(2);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  await tick();
  reports.select(failed);
  await tick(30000);
  expect(external.loadExternal).toHaveBeenCalledTimes(3);
  vi.mocked(external.loadExternal).mockResolvedValue({
    items: [failed],
    canRetry: true,
  });
  reports.select();
  await tick(30000);
  expect(external.loadExternal).toHaveBeenCalledTimes(4);
});

it.each(['head', 'account', 'access', 'offline', 'unmount'] as const)(
  'cancels a pending refresh and discards its response on %s change',
  async (reason) => {
    const deferred = Promise.withResolvers<typeof first>();
    vi.mocked(external.loadExternal).mockReturnValueOnce(deferred.promise);
    const { reports, change } = session();
    reports.toggle('panel', 'external');
    const signal = vi.mocked(external.loadExternal).mock.calls[0][1];
    change[reason]();
    expect(signal.aborted).toBe(true);
    deferred.resolve(first);
    await tick(30000);
    expect(reports.active).toBeUndefined();
    expect(reports.external).toBeUndefined();
    expect(reports.loading).toBe(false);
    expect(external.loadExternal).toHaveBeenCalledOnce();
  },
);

it('drops a selected service on a new SHA and ignores a late preflight from the previous account', async () => {
  const { reports, change, invalidate } = session();
  reports.toggle('dialog', 'external');
  await tick();
  reports.select(failed);
  change.head();
  expect(reports.candidate).toBeUndefined();
  await reports.retry();
  expect(external.retryExternal).not.toHaveBeenCalled();
  reports.toggle('dialog', 'external');
  await tick();
  reports.select(failed);
  const result = reports.retry();
  const [, , signal, current] = vi.mocked(external.retryExternal).mock.calls[0];
  expect(current()).toBe(true);
  change.account();
  expect(signal.aborted).toBe(true);
  expect(current()).toBe(false);
  await result;
  expect(invalidate).not.toHaveBeenCalled();
  expect(reports.accepted).toBe(false);
});

it('submits once and keeps the actual failed status until GitLab reports a change', async () => {
  const { reports, invalidate } = session();
  reports.toggle('panel', 'external');
  await tick();
  reports.select(pending);
  expect(reports.candidate).toBeUndefined();
  reports.select(failed);
  await Promise.all([reports.retry(), reports.retry()]);
  await tick();
  expect(external.retryExternal).toHaveBeenCalledOnce();
  expect(invalidate).toHaveBeenCalledOnce();
  expect(external.loadExternal).toHaveBeenCalledTimes(2);
  expect(reports.candidate).toBeUndefined();
  expect(reports.accepted).toBe(true);
  expect(reports.external?.items[0].status).toBe('failed');
  reports.close('panel');
  await tick(30000);
  expect(external.loadExternal).toHaveBeenCalledTimes(2);
});
