import { afterEach, expect, it, vi } from 'vitest';
import { listBranchPipelines, listBranchRequests } from './branches';
import { listFileRequests } from './file-requests';
import { listFileTemplates, loadFileTemplate } from './templates';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example.com',
  gitToken: 'fixture',
};
const signal = new AbortController().signal;
const createFetch = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

it('looks up only open MRs targeting the default branch and ignores forks with matching names', async () => {
  const item = {
    id: 1,
    iid: 38,
    title: 'Change',
    source_project_id: 12,
    target_project_id: 12,
    source_branch: 'topic',
    target_branch: 'trunk/release',
    state: 'opened',
  };
  const fetch = createFetch()
    .mockResolvedValueOnce(
      Response.json(
        [
          { ...item, source_project_id: 15 },
          { ...item, id: 2, state: 'closed' },
          { ...item, id: 3, target_branch: 'main' },
        ],
        { headers: { 'X-Next-Page': '2' } },
      ),
    )
    .mockResolvedValueOnce(Response.json([{ ...item, id: 4 }]));
  expect(
    await listBranchRequests(connection, 12, item.target_branch, signal),
  ).toEqual([{ iid: 38, title: 'Change', ref: 'topic' }]);
  expect(
    fetch.mock.calls.map(([url]) =>
      new URL(String(url), connection.gitlabUrl).searchParams.get('page'),
    ),
  ).toEqual(['1', '2']);
  expect(String(fetch.mock.calls[0][0])).toContain(
    '/projects/12/merge_requests?state=opened&scope=all&target_branch=trunk%2Frelease',
  );
});

it('asks GitLab for one pipeline per branch with collection pagination, never per ref', async () => {
  const pipeline = {
    id: 55,
    sha: 'abc',
    status: 'pending',
    ref: 'new',
    project_id: 12,
  };
  const fetch = createFetch().mockResolvedValueOnce(
    Response.json([pipeline, { ...pipeline, id: 56, project_id: 99 }]),
  );
  expect(await listBranchPipelines(connection, 12, signal)).toEqual([
    { id: 55, ref: 'new', status: 'pending', sha: 'abc' },
  ]);
  expect(fetch).toHaveBeenCalledOnce();
  expect(String(fetch.mock.calls[0][0])).toContain(
    '/projects/12/pipelines?scope=branches&per_page=100',
  );
});

it('pages open file requests with an exact file path, target and fixed window', async () => {
  const request = {
    iid: '7',
    title: 'Fix',
    targetBranch: 'test/stable',
    sourceBranch: 'feature',
  };
  const response = (hasNextPage: boolean) =>
    Response.json({
      data: {
        project: {
          mergeRequests: {
            nodes: [request],
            count: 2,
            pageInfo: { hasNextPage, endCursor: 'page-2' },
          },
        },
      },
    });
  const fetch = createFetch()
    .mockResolvedValueOnce(response(true))
    .mockResolvedValueOnce(response(false));
  const args = [
    connection,
    'team/session',
    'test/stable',
    'nested/ data #1.ts ',
    signal,
  ] as const;
  const page = await listFileRequests(...args);
  expect(page.items).toEqual([request]);
  expect(page.next).toBe('page-2');
  const second = await listFileRequests(...args, {
    since: page.since,
    after: page.next!,
  });
  expect(second.next).toBeUndefined();
  const body = JSON.parse(String(fetch.mock.calls[1][1]?.body));
  expect(body.variables).toEqual({
    project: args[1],
    target: args[2],
    path: args[3],
    since: page.since,
    after: 'page-2',
  });
  expect(body.query).toContain(
    'state: opened, targetBranches: [$target], blobPath: $path, createdAfter: $since',
  );
});

it('never substitutes unrelated MRs on unsupported or malformed file responses', async () => {
  const fetch = createFetch()
    .mockResolvedValueOnce(
      Response.json({
        errors: [
          {
            message: 'Unknown argument',
            extensions: { code: 'argumentNotAccepted' },
          },
        ],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        data: {
          project: {
            mergeRequests: {
              count: 1,
              nodes: [{ iid: '7', targetBranch: 'dev' }],
            },
          },
        },
      }),
    );
  const args = [connection, 'team/session', 'main', 'file', signal] as const;
  expect(await listFileRequests(...args)).toMatchObject({
    count: 0,
    items: [],
  });
  await expect(listFileRequests(...args)).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('distinguishes same-name templates from ancestors and sends the encoded template key', async () => {
  const item = { name: 'Node', key: 'Node + API/v2' };
  const ancestor = { ...item, source_template_project_id: 888 };
  const fetch = createFetch()
    .mockResolvedValueOnce(Response.json([item, ancestor]))
    .mockResolvedValueOnce(Response.json({ content: 'node_modules/\n' }));
  expect(await listFileTemplates(connection, 12, 'gitignores', signal)).toEqual(
    [item, ancestor],
  );
  expect(
    await loadFileTemplate(connection, 12, 'gitignores', ancestor, signal),
  ).toBe('node_modules/\n');
  expect(String(fetch.mock.calls[1][0])).toContain(
    '/projects/12/templates/gitignores/Node%20%2B%20API%2Fv2?source_template_project_id=888',
  );
});

it('rejects invalid template keys and malformed or empty content before insertion', async () => {
  const fetch = createFetch()
    .mockResolvedValueOnce(Response.json({ content: '' }))
    .mockResolvedValueOnce(Response.json({ content: null }));
  for (const key of ['.', '..', '', 'empty', 'broken']) {
    await expect(
      loadFileTemplate(
        connection,
        12,
        'licenses',
        { name: 'License', key },
        signal,
      ),
    ).rejects.toThrow();
  }
  expect(fetch).toHaveBeenCalledTimes(2);
});
