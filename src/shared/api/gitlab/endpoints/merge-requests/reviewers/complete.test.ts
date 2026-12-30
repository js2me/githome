import { afterEach, expect, it, vi } from 'vitest';
import { request } from '../suggestions/fixture';
import { finishReview, type ReviewTarget, readCompletion } from './complete';

const actor = 'gid://gitlab/User/21';
const target: ReviewTarget = {
  connection: {
    id: 'one',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'test',
  },
  request: {
    ...request,
    author: { id: 22, name: 'Author', username: 'author' },
  },
  projectPath: 'team/service',
  user: 21,
};
const signal = new AbortController().signal;

function fixture() {
  const interaction = {
    approved: false,
    reviewState: 'REQUESTED_CHANGES',
    updatedAt: '2026-12-29T13:30:17Z' as string | null,
  };
  const reviewer = { id: actor, mergeRequestInteraction: interaction };
  const reviewers = { pageInfo: { hasNextPage: false }, nodes: [reviewer] };
  const mergeRequest = {
    id: 'gid://gitlab/MergeRequest/101',
    iid: '7',
    diffHeadSha: request.sha,
    allowsMultipleReviewers: true,
    userPermissions: { createNote: true },
    reviewers,
  };
  const data = {
    currentUser: { id: actor },
    project: { id: 'gid://gitlab/Project/17', mergeRequest },
  };
  const server = {
    version: '19.7.0-ee',
    data,
    reviewers,
    mergeRequest,
    interaction,
    accept: true,
    approvals: {
      user_can_approve: true,
      user_has_approved: false,
      approved_by: [] as { user: { id: number } }[],
    },
    latest: { ...target.request },
    writes: [] as unknown[],
    queries: [] as unknown[],
  };
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    const path = new URL(url, 'https://example.org').pathname;
    if (path.endsWith('/version'))
      return Response.json({ version: server.version });
    if (path.endsWith('/api/graphql')) {
      const body = JSON.parse(String(options.body));
      expect(body.query).toContain('query MyReviewState');
      expect(body.query).toContain('reviewState approved updatedAt');
      server.queries.push(body.variables);
      return Response.json({ data });
    }
    if (
      path.endsWith('/projects/17/merge_requests/7/draft_notes/bulk_publish')
    ) {
      expect(options.method).toBe('POST');
      server.writes.push(JSON.parse(String(options.body)));
      if (server.accept) {
        interaction.reviewState = 'REVIEWED';
        reviewers.nodes = [reviewer];
      }
      return new Response(null, { status: 204 });
    }
    expect(options.cache).toBe('no-store');
    if (path.endsWith('/approvals')) return Response.json(server.approvals);
    if (path.endsWith('/projects/17/merge_requests/7'))
      return Response.json(server.latest);
    throw new Error(path);
  });
  return server;
}
afterEach(() => vi.unstubAllGlobals());

it.each([
  'REQUESTED_CHANGES',
  'UNREVIEWED',
  'REVIEW_STARTED',
  'UNAPPROVED',
  'UNASSIGNED',
])(
  'completes %s only with an empty list of draft IDs and checks the recorded state',
  async (state) => {
    const server = fixture();
    if (state === 'UNASSIGNED') server.reviewers.nodes = [];
    else {
      server.approvals.user_can_approve = false;
      server.interaction.reviewState = state;
    }
    const expected = await readCompletion(target, signal);
    expect(expected?.state).toBe(state);
    expect(await finishReview(target, expected!, () => true, signal)).toBe(
      true,
    );
    expect(server.writes).toEqual([{ ids: [], reviewer_state: 'reviewed' }]);
    expect(server.queries).toEqual(
      Array(3).fill({ path: 'team/service', iid: '7' }),
    );
    expect(await readCompletion(target, signal)).toBeUndefined();
  },
);

it.each(['19.6.9-ee', '19.7.0-pre', '', 'dev'])(
  'never offers a state change on %s',
  async (version) => {
    const server = fixture();
    server.version = version;
    expect(await readCompletion(target, signal)).toBeUndefined();
    expect(server.queries).toEqual([]);
    expect(server.writes).toEqual([]);
  },
);

type Server = ReturnType<typeof fixture>;
const changed: Array<[string, (server: Server) => void]> = [
  [
    'account',
    (s) => {
      s.data.currentUser.id = 'gid://gitlab/User/24';
    },
  ],
  [
    'project',
    (s) => {
      s.data.project.id = 'gid://gitlab/Project/18';
    },
  ],
  [
    'MR id',
    (s) => {
      s.mergeRequest.id = '102';
    },
  ],
  [
    'MR iid',
    (s) => {
      s.mergeRequest.iid = '8';
    },
  ],
  [
    'head',
    (s) => {
      s.mergeRequest.diffHeadSha = 'f'.repeat(40);
    },
  ],
  [
    'comment permission',
    (s) => {
      s.mergeRequest.userPermissions.createNote = false;
    },
  ],
  [
    'reviewer page',
    (s) => {
      s.reviewers.pageInfo.hasNextPage = true;
    },
  ],
  [
    'duplicate reviewer',
    (s) => {
      s.reviewers.nodes.push(s.reviewers.nodes[0]!);
    },
  ],
  [
    'no free reviewer slot',
    (s) => {
      s.reviewers.nodes[0]!.id = 'gid://gitlab/User/8';
      s.mergeRequest.allowsMultipleReviewers = false;
    },
  ],
  [
    'reviewer assignment',
    (s) => {
      s.reviewers.nodes = [];
    },
  ],
  [
    'earlier approval',
    (s) => {
      s.interaction.approved = true;
    },
  ],
  [
    'latest approval',
    (s) => {
      s.approvals.user_has_approved = true;
    },
  ],
  [
    'approval list',
    (s) => {
      s.approvals.approved_by = [{ user: { id: 21 } }];
    },
  ],
  [
    'decision',
    (s) => {
      s.interaction.reviewState = 'REVIEW_STARTED';
    },
  ],
  [
    'review timestamp',
    (s) => {
      s.interaction.updatedAt = '2026-12-30T09:15:10Z';
    },
  ],
  [
    'malformed timestamp',
    (s) => {
      s.interaction.updatedAt = 'changed';
    },
  ],
  [
    'remote target',
    (s) => {
      s.latest.target_branch = 'stable';
    },
  ],
  [
    'remote draft',
    (s) => {
      s.latest.draft = true;
    },
  ],
  [
    'author',
    (s) => {
      s.latest.author = { ...target.request.author!, id: 78 };
    },
  ],
  [
    'version',
    (s) => {
      s.version = '19.6.1-ee';
    },
  ],
];
it.each(changed)('does not write after a change in %s', async (_, change) => {
  const server = fixture();
  const expected = await readCompletion(target, signal);
  change(server);
  expect(await finishReview(target, expected!, () => true, signal)).toBe(false);
  expect(server.writes).toEqual([]);
});

it('rejects the author and a stale local selection before writing', async () => {
  const server = fixture();
  expect(await readCompletion({ ...target, user: 22 }, signal)).toBeUndefined();
  expect(server.queries).toHaveLength(0);
  const expected = await readCompletion(target, signal);
  expect(
    await finishReview(
      target,
      expected!,
      vi.fn().mockReturnValueOnce(true).mockReturnValue(false),
      signal,
    ),
  ).toBe(false);
  expect(server.writes).toEqual([]);
});

it('does not infer a successful review from 204, or retry it automatically', async () => {
  const server = fixture();
  server.accept = false;
  server.interaction.updatedAt = null;
  server.mergeRequest.id = String(request.id);
  const expected = await readCompletion(target, signal);
  expect(await finishReview(target, expected!, () => true, signal)).toBe(false);
  expect(server.writes).toEqual([{ ids: [], reviewer_state: 'reviewed' }]);
});
