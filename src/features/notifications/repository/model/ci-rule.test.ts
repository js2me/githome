import { observable, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, expect, it, vi } from 'vitest';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { CiRuleEditor } from './ci-rule';

const account = {
  id: 'id',
  gitToken: 'token',
  gitlabUrl: 'https://gitlab.example',
};
function setup(isJob: boolean) {
  const notifications = observable({ enabled: false, allowed: true });
  const workspace = {
    stores: { notifications, settings: { activeConnection: account } },
  } as unknown as Workspace;
  const editor = new CiRuleEditor(isJob, -1, undefined, workspace, 11);
  return { editor, notifications };
}
afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('normalizes exact ref and job names and enforces valid status combinations', () => {
  const { editor } = setup(true);
  expect(editor.valid).toBe(false);
  editor.setSource('tag');
  editor.setJob('  build:prod  ');
  expect(editor.valid).toBe(false);
  editor.setRef(' v2.0 ');
  editor.toggle('failed');
  editor.toggle('canceled');
  editor.toggle('manual');
  expect(editor.rule).toMatchObject({
    job: 'build:prod',
    ref: 'v2.0',
    source: 'tag',
    events: ['failed', 'canceled'],
  });
  editor.toggle('finished');
  expect(editor.rule.events).toEqual(['finished']);
  editor.toggle('finished');
  expect(editor.valid).toBe(false);
  editor.setSource('mr');
  expect(editor.rule.ref).toBe('');
  editor.dispose();
  const { editor: run } = setup(false);
  run.toggle('started');
  run.toggle('failed');
  expect(run.rule.events).toEqual(['started', 'failed']);
  run.toggle('changed');
  expect(run.rule.events).toEqual(['started', 'changed']);
  run.dispose();
});

it('saves tag scopes without looking up patterns and clears the ref for all tags', async () => {
  vi.useFakeTimers();
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  const { editor, notifications } = setup(true);
  runInAction(() => {
    notifications.enabled = true;
  });
  editor.setSource('tagPattern');
  editor.setJob('deploy');
  editor.setField('ref');
  editor.setRef('  ');
  expect(editor.valid).toBe(false);
  editor.setRef(' release-*-prod ');
  expect(editor.valid).toBe(true);
  expect(editor.rule).toMatchObject({
    source: 'tagPattern',
    ref: 'release-*-prod',
    job: 'deploy',
  });
  await vi.advanceTimersByTimeAsync(500);
  expect(request).not.toHaveBeenCalled();
  editor.setSource('allTags');
  expect(editor.needsRef).toBe(false);
  expect(editor.valid).toBe(true);
  expect(editor.rule).toMatchObject({
    source: 'allTags',
    ref: '',
    job: 'deploy',
  });
  editor.setSource('tag');
  expect(editor.valid).toBe(false);
  editor.dispose();
});

it('issues no autocomplete requests while off and cancels pending, debounced and unmounted reads', async () => {
  vi.useFakeTimers();
  const request = vi.fn<typeof fetch>().mockImplementation(
    (_url, options) =>
      new Promise((_, reject) => {
        options?.signal?.addEventListener(
          'abort',
          () => reject(new Error('aborted')),
          { once: true },
        );
      }),
  );
  vi.stubGlobal('fetch', request);
  const { editor, notifications } = setup(false);
  editor.setSource('branch');
  editor.setField('ref');
  editor.setRef('main');
  await vi.advanceTimersByTimeAsync(500);
  expect(request).not.toHaveBeenCalled();
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  runInAction(() => {
    notifications.enabled = true;
  });
  editor.setRef('release');
  await vi.advanceTimersByTimeAsync(250);
  expect(request).toHaveBeenCalledOnce();
  expect(String(request.mock.calls[0][0])).toContain('search=release');
  runInAction(() => {
    notifications.enabled = false;
  });
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  runInAction(() => {
    notifications.enabled = true;
  });
  editor.dispose();
  await vi.advanceTimersByTimeAsync(500);
  expect(request).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
