import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  type ExternalCheck,
  loadExternal,
  retryExternal,
  serviceHost,
} from './external';
import type { ReportScope } from './scope';
import {
  loadTrain,
  pipelineLink,
  removeFromTrain,
  sortedTrain,
  type TrainEntry,
} from './train';

const host = 'https://gitlab.example.test';
const branch = 'release/next';
const sha = 'a'.repeat(40);
const scope: ReportScope = {
  project: {
    id: 22,
    name: 'Repo',
    path_with_namespace: 'team/repo',
    web_url: host,
    permissions: { group_access: { access_level: 30 } },
  },
  connection: { id: 'example', gitlabUrl: host, gitToken: 'fixture' },
  mr: {
    project_id: 22,
    id: 102,
    iid: 2,
    title: 'MR 2',
    state: 'opened',
    source_branch: 'topic',
    target_branch: branch,
    updated_at: '2026-12-30',
    web_url: host,
    sha,
    diff_refs: { base_sha: 'base', head_sha: sha, start_sha: 'start' },
    merge_when_pipeline_succeeds: true,
    author: { id: 501 },
  },
};
const car = (iid: number): TrainEntry => ({
  id: iid + 200,
  target_branch: branch,
  status: 'fresh',
  merge_request: { id: 100 + iid, iid, project_id: 22, title: `MR ${iid}` },
  pipeline: {
    id: 300 + iid,
    project_id: 22,
    status: 'running',
    web_url: `${host}/team/repo/-/pipelines/${300 + iid}?token=private`,
  },
});
const check: ExternalCheck = {
  id: 9,
  name: 'Service',
  external_url: 'https://audit.test/check?secret=priv',
  status: 'failed',
};
const signal = new AbortController().signal;
const request = vi.fn<typeof fetch>();
beforeEach(() => {
  request.mockReset();
  vi.stubGlobal('fetch', request);
});
afterEach(() => vi.unstubAllGlobals());
const url = (index = 0) => new URL(String(request.mock.calls[index][0]), host);
const writes = () =>
  request.mock.calls.filter(
    ([raw, init]) =>
      init?.method === 'POST' && !String(raw).endsWith('/graphql'),
  );

it('reads every active page for the encoded branch and sorts by queue ID, not IID or pipeline SHA', async () => {
  request
    .mockResolvedValueOnce(
      Response.json([{ ...car(3), id: 195 }, car(2)], {
        headers: { 'X-Next-Page': '2' },
      }),
    )
    .mockResolvedValueOnce(Response.json([{ ...car(1), id: 211 }]))
    .mockResolvedValueOnce(Response.json(scope.mr));
  const result = await loadTrain(scope, signal);
  expect(result.ordered.map((row) => row.merge_request.iid)).toEqual([3, 2, 1]);
  expect(result.index).toBe(1);
  expect(url().pathname).toMatch(/projects\/22\/merge_trains\/release%2Fnext$/);
  expect(Object.fromEntries(url().searchParams)).toMatchObject({
    scope: 'active',
    sort: 'asc',
    page: '1',
  });
  expect(url(1).searchParams.get('page')).toBe('2');
  expect(
    request.mock.calls.every(([, init]) => init?.cache === 'no-store'),
  ).toBe(true);
});

it('rejects duplicate requests, a recycled IID and a different train or project', () => {
  expect(sortedTrain(scope, [car(1)]).index).toBe(-1);
  expect(() => sortedTrain(scope, [car(1), car(1)])).toThrow();
  expect(() =>
    sortedTrain(scope, [{ ...car(2), target_branch: 'main' }]),
  ).toThrow();
  expect(() =>
    sortedTrain(scope, [
      { ...car(2), merge_request: { ...car(2).merge_request, id: 999 } },
    ]),
  ).toThrow();
  expect(() =>
    sortedTrain(scope, [
      {
        ...car(1),
        merge_request: { ...car(1).merge_request, project_id: 999 },
      },
    ]),
  ).toThrow();
});

it('displays only the service host and safe same-origin pipeline permalinks', () => {
  expect(serviceHost(check)).toBe('audit.test');
  for (const external_url of [
    '',
    'bad',
    'javascript:alert(1)',
    'https://user:secret@audit.test',
  ])
    expect(serviceHost({ ...check, external_url })).toBeUndefined();
  const row = car(1);
  expect(pipelineLink(host, row)).toBe(`${host}/team/repo/-/pipelines/301`);
  for (const web_url of [
    'https://other.test/-/pipelines/301',
    `${host}/-/pipelines/302`,
    'javascript:alert(1)',
    'not a url',
  ]) {
    expect(
      pipelineLink(host, { ...row, pipeline: { ...row.pipeline!, web_url } }),
    ).toBeUndefined();
  }
});

function checks(items = [check], project = scope.project, mr = scope.mr) {
  request
    .mockResolvedValueOnce(Response.json(items))
    .mockResolvedValueOnce(Response.json(project))
    .mockResolvedValueOnce(Response.json(mr));
}

it('retries the same failed check without ever sending a status response', async () => {
  checks();
  request.mockResolvedValueOnce(new Response(null, { status: 202 }));
  await retryExternal(scope, check, signal, () => true);
  expect(writes()).toHaveLength(1);
  expect(url(3).pathname).toMatch(
    /projects\/22\/merge_requests\/2\/status_checks\/9\/retry$/,
  );
  expect(request.mock.calls[3][1]?.body).toBeUndefined();
});

it('refuses a changed revision, destination or role, even if the original check failed', async () => {
  const retry = () => retryExternal(scope, check, signal, () => true);
  checks([check], scope.project, { ...scope.mr, sha: 'b'.repeat(40) });
  await expect(retry()).rejects.toMatchObject({ reason: 'stale' });
  checks([check], { ...scope.project, archived: true });
  await expect(retry()).rejects.toMatchObject({ reason: 'denied' });
  checks([check], {
    ...scope.project,
    permissions: { project_access: { access_level: 20 } },
  });
  await expect(retry()).rejects.toMatchObject({ reason: 'denied' });
  checks([{ ...check, status: 'passed' }]);
  await expect(retry()).rejects.toMatchObject({ reason: 'changed' });
  checks([{ ...check, external_url: 'https://other.example.test' }]);
  await expect(retry()).rejects.toMatchObject({ reason: 'changed' });
  checks();
  await expect(
    retryExternal(scope, check, signal, () => false),
  ).rejects.toMatchObject({ reason: 'stale' });
  expect(writes()).toHaveLength(0);
});

it('never interprets an invalid or uncertain reply as success', async () => {
  request.mockResolvedValueOnce(
    Response.json([{ ...check, status: 'unexpected' }]),
  );
  await expect(loadExternal(scope, signal)).rejects.toMatchObject({
    reason: 'invalid',
  });
  checks();
  request.mockResolvedValueOnce(Response.json({ message: 'OK' }));
  await expect(
    retryExternal(scope, check, signal, () => true),
  ).rejects.toMatchObject({ reason: 'uncertain' });
  expect(writes()).toHaveLength(1);
});

const options = {
  autoMergeEnabled: true,
  mergeOngoing: false,
  diffHeadSha: sha,
  userPermissions: { canMerge: true },
};
function cancellation(
  override: Partial<typeof options> = {},
  entries = [car(2)],
) {
  request
    .mockResolvedValueOnce(Response.json(entries))
    .mockResolvedValueOnce(
      Response.json({
        data: { project: { mergeRequest: { ...options, ...override } } },
      }),
    )
    .mockResolvedValueOnce(Response.json(scope.mr));
}
it('uses cancel_auto_merge only after checking membership, SHA and access', async () => {
  const cancel = () => removeFromTrain(scope, 202, 10, signal, () => true);
  cancellation({}, [car(1)]);
  await expect(cancel()).rejects.toMatchObject({ key: 'mrReports.stale' });
  cancellation({ autoMergeEnabled: false });
  await expect(cancel()).rejects.toMatchObject({ key: 'mrReports.stale' });
  cancellation({ diffHeadSha: 'changed' });
  await expect(cancel()).rejects.toMatchObject({ key: 'mrReports.stale' });
  cancellation({ userPermissions: { canMerge: false } });
  await expect(cancel()).rejects.toMatchObject({ key: 'mrReports.denied' });
  expect(writes()).toHaveLength(0);
  cancellation();
  request.mockResolvedValueOnce(
    Response.json(
      { ...scope.mr, merge_when_pipeline_succeeds: false },
      { status: 201 },
    ),
  );
  await expect(cancel()).resolves.toEqual({
    merge_when_pipeline_succeeds: false,
  });
  expect(writes()).toHaveLength(1);
  expect(String(writes()[0][0])).toMatch(
    /projects\/22\/merge_requests\/2\/cancel_auto_merge$/,
  );
});

it('does not clear the badge after an unconfirmed train removal', async () => {
  cancellation();
  request.mockResolvedValueOnce(Response.json(scope.mr, { status: 201 }));
  await expect(
    removeFromTrain(scope, 202, 10, signal, () => true),
  ).rejects.toMatchObject({ key: 'mrReports.cancelUncertain' });
});
