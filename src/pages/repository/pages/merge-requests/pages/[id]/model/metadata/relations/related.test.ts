import { onlineManager } from '@tanstack/query-core';
import { observable, runInAction } from '@xmob/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as read from '@/shared/api/gitlab/endpoints/merge-requests/relations/read';
import type { MrInfoModel } from '../../mr-info';
import { issueHref, issueReference } from './links';
import { MrRelated } from './related';

const connection = {
  id: 'a/b',
  gitlabUrl: 'https://gitlab.test',
  gitToken: 'fixture',
  jiraUrl: 'https://tracker.test/jira/',
};
const issue: read.RelatedIssue = {
  kind: 'gitlab',
  id: 4,
  iid: 5,
  projectId: 7,
  title: 'History',
  state: 'opened',
  confidential: true,
  fullReference: 'team/other#5',
};
const controller = () => new AbortController();
let session: AbortController;
beforeEach(() => {
  session = controller();
  vi.spyOn(read, 'participants').mockResolvedValue([]);
  vi.spyOn(read, 'relatedIssues').mockResolvedValue({
    items: [{ issue, closing: true }],
    missing: undefined,
  });
});
afterEach(() => {
  session.abort();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

function context() {
  const account = observable.box('first');
  const sha = observable.box('head');
  const info = {
    get mergeContext() {
      return {
        project: { id: 77 },
        mergeRequestIid: 1,
        connection: { ...connection, id: account.get() },
      };
    },
    get mergeRequestDetail() {
      return {
        id: 101,
        project_id: 77,
        iid: 1,
        sha: sha.get(),
        state: 'merged',
      };
    },
  } as unknown as MrInfoModel;
  return { account, sha, model: new MrRelated(info, session.signal) };
}

it('uses account-scoped issue links and only valid Jira keys on the configured tracker', () => {
  const external = {
    kind: 'external' as const,
    id: 'APP-25',
    title: 'History',
  };
  expect(issueReference(issue, 7)).toBe('#5');
  expect(issueReference(issue, 77)).toBe('team/other#5');
  expect(issueHref(issue, connection, {})).toBe(
    '/repository/7/issues/5?account=a%2Fb',
  );
  expect(issueHref(external, connection, {})).toBe(
    'https://tracker.test/jira/browse/APP-25',
  );
  expect(
    issueHref({ ...external, id: 'APP-25?token' }, connection, {}),
  ).toBeUndefined();
  expect(
    issueHref(
      external,
      { ...connection, jiraUrl: 'https://user:secret@tracker.test' },
      {},
    ),
  ).toBeUndefined();
  expect(
    issueHref(external, connection, {
      'APP-25': 'https://tracker.test/browse/APP-25?token=private',
    }),
  ).toBe('https://tracker.test/browse/APP-25');
});

it('loads on demand even after merge, searches locally and never requests while offline', async () => {
  const { model } = context();
  onlineManager.setOnline(false);
  model.toggle('issues');
  onlineManager.setOnline(true);
  await model.refresh();
  expect(read.relatedIssues).not.toHaveBeenCalled();
  model.toggle('issues');
  await Promise.resolve();
  model.setSearch('other#5');
  expect(model.rows).toHaveLength(1);
  model.setSearch('missing');
  expect(model.rows).toHaveLength(0);
  expect(read.relatedIssues).toHaveBeenCalledOnce();
  onlineManager.setOnline(false);
  expect(model.active).toBeUndefined();
  expect(model.results).toBeUndefined();
});

it.each(['account', 'sha', 'tab', 'close'] as const)(
  'drops late participants on %s switch',
  async (reason) => {
    const deferred =
      Promise.withResolvers<Awaited<ReturnType<typeof read.participants>>>();
    vi.mocked(read.participants).mockReturnValueOnce(deferred.promise);
    const { account, sha, model } = context();
    model.toggle('people');
    const signal = vi.mocked(read.participants).mock.calls[0][1];
    if (reason === 'account') runInAction(() => account.set('next'));
    if (reason === 'sha') runInAction(() => sha.set('new'));
    if (reason === 'tab') model.toggle('issues');
    if (reason === 'close') model.close();
    expect(signal.aborted).toBe(true);
    deferred.resolve([]);
    await Promise.resolve();
    expect(model.results?.kind).toBe(reason === 'tab' ? 'issues' : undefined);
  },
);
