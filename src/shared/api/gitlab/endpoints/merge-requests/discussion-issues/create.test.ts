import { afterEach, expect, it, vi } from 'vitest';
import { createDiscussionIssue } from './create';
import {
  type DiscussionDetails,
  discussionRevision,
  type IssueDiscussion,
  unresolvedThread,
} from './target';

const id = '4a'.repeat(20);
const connection = {
  id: 'work',
  gitlabUrl: 'https://gitlab.test/lab',
  gitToken: 'fake-private-token',
};
const note = {
  id: 456,
  author: { id: 125, username: 'anne' },
  body: 'Original text should never be submitted',
  resolvable: true,
  resolved: false,
  internal: false,
  confidential: false,
  created_at: '2026-12-26T16:31:00Z',
  updated_at: '2026-12-26T16:31:00Z',
  project_id: 42,
  noteable_id: 319,
  noteable_iid: 12,
  noteable_type: 'MergeRequest',
};
const discussion = {
  id,
  individual_note: false,
  notes: [note, { ...note, id: 457 }],
};
const target: IssueDiscussion = {
  connection,
  projectId: 42,
  projectPath: 'company/apps/example',
  mrId: 319,
  iid: 12,
  discussionId: id,
  rootId: 456,
  revision: discussionRevision(discussion),
};
const link =
  'https://gitlab.test/lab/company/apps/example/-/merge_requests/12#note_456';
const fields = {
  title: ' Resolve billing edge case ',
  description: '  Add regression test ',
  confidential: true,
};

function fixture() {
  const writes: unknown[] = [];
  const access = {
    note: {
      id: 'gid://gitlab/DiffNote/456',
      noteableType: 'MergeRequest',
      project: { id: 'gid://gitlab/Project/42' },
      internal: false,
      userPermissions: { resolveNote: true },
    },
    project: {
      id: 'gid://gitlab/Project/42',
      userPermissions: { createIssue: true },
    },
  };
  const issue = {
    id: 987,
    iid: 53,
    project_id: 42,
    title: fields.title.trim(),
  };
  const controller = new AbortController();
  const data = {
    thread: structuredClone(discussion) as DiscussionDetails,
    threadStatus: 200,
    access,
    issue,
    postStatus: 201,
    result: 'resolved' as 'resolved' | 'open' | 'unknown' | 'network',
    writes,
    controller,
    current: () => true,
  };
  const http = vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input, 'https://app.test');
    expect(url.href).not.toContain(connection.gitToken);
    expect(new Headers(init.headers).get('PRIVATE-TOKEN')).toBe(
      connection.gitToken,
    );
    expect(init.signal).toBeInstanceOf(AbortSignal);
    if (url.pathname.endsWith('/api/graphql')) {
      const body = JSON.parse(String(init.body));
      expect(body.query).toContain('createIssue');
      expect(body.query).toContain('resolveNote');
      expect(body.variables).toEqual({
        note: 'gid://gitlab/Note/456',
        path: 'company/apps/example',
      });
      return Response.json({ data: access });
    }
    if (init.method === 'POST') {
      expect(url.pathname).toMatch(/\/api\/v4\/projects\/42\/issues$/);
      writes.push(JSON.parse(String(init.body)));
      if (data.result === 'network') throw new TypeError('Lost response');
      return Response.json(issue, { status: data.postStatus });
    }
    expect(
      url.pathname.endsWith(
        `/api/v4/projects/42/merge_requests/12/discussions/${id}`,
      ),
    ).toBe(true);
    expect(init.cache).toBe('no-store');
    if (!writes.length)
      return Response.json(data.thread, { status: data.threadStatus });
    if (data.result === 'unknown') return Response.json({}, { status: 404 });
    return Response.json({
      ...data.thread,
      notes: data.thread.notes.map((note) => ({
        ...note,
        resolved: data.result === 'resolved',
      })),
    });
  });
  vi.stubGlobal('fetch', http);
  const send = (patch?: Partial<IssueDiscussion>) =>
    createDiscussionIssue(
      { ...target, ...patch },
      fields,
      controller.signal,
      data.current,
    );
  return { send, data, http };
}
afterEach(() => vi.unstubAllGlobals());

it('binds both IDs and an explicit link to the verified target in a single authenticated create', async () => {
  const { send, data, http } = fixture();
  await expect(send()).resolves.toEqual({
    iid: 53,
    title: fields.title.trim(),
    resolution: 'resolved',
  });
  expect(http).toHaveBeenCalledTimes(4);
  expect(data.writes).toEqual([
    {
      title: 'Resolve billing edge case',
      description: `Add regression test\n\n[!12 · #456](${link})`,
      confidential: true,
      merge_request_to_resolve_discussions_of: 12,
      discussion_to_resolve: id,
    },
  ]);
  expect(JSON.stringify(data.writes)).not.toContain(note.body);
});

it.each([
  undefined,
  null,
  '',
  ' ',
  '#',
  '../notes',
  'a?b',
  '-',
  '0',
  'undefined',
  'null',
  1,
])(
  'never falls back to resolving all threads for a bad discussion ID %s',
  async (value) => {
    const { send, http } = fixture();
    await expect(send({ discussionId: value as string })).rejects.toMatchObject(
      { reason: 'changed' },
    );
    expect(http).not.toHaveBeenCalled();
  },
);

it.each([
  'system',
  'individual',
  'resolved',
  'private',
  'confidential reply',
  'disallowed',
])('hides the command on a %s discussion', (kind) => {
  const clone = structuredClone(discussion) as DiscussionDetails;
  if (kind === 'system') clone.notes[0].system = true;
  if (kind === 'individual') clone.individual_note = true;
  if (kind === 'resolved') for (const note of clone.notes) note.resolved = true;
  if (kind === 'private') clone.notes[0].internal = true;
  if (kind === 'confidential reply') clone.notes[1].confidential = true;
  if (kind === 'disallowed') clone.notes[0].can_toggle_resolution = false;
  expect(unresolvedThread(clone)).toBe(false);
});

it.each([
  'id',
  'root',
  'project',
  'noteable',
  'iid',
  'edited',
  'resolved',
  'added reply',
  'project path',
  'access note',
  'stale',
  'gone',
])('blocks a changed %s before submitting', async (kind) => {
  const { send, data } = fixture();
  const { thread, access } = data;
  if (kind === 'id') thread.id = 'other';
  if (kind === 'root') thread.notes[0].id++;
  if (kind === 'project') thread.notes[1].project_id = 999;
  if (kind === 'noteable') thread.notes[0].noteable_type = 'Issue';
  if (kind === 'iid') thread.notes[0].noteable_iid = 13;
  if (kind === 'edited') thread.notes[1].body = 'Changed';
  if (kind === 'resolved') thread.resolved = true;
  if (kind === 'added reply') thread.notes.push({ ...note, id: 481 });
  if (kind === 'project path') access.project.id = 'gid://gitlab/Project/53';
  if (kind === 'access note') access.note.id = 'gid://gitlab/Note/789';
  if (kind === 'stale') data.current = () => false;
  if (kind === 'gone') data.threadStatus = 404;
  await expect(send()).rejects.toMatchObject({ reason: 'changed' });
  expect(data.writes).toHaveLength(0);
});

it.each(['internal', 'confidential', 'unverified', 'access'])(
  'refuses %s note visibility at verification',
  async (kind) => {
    const { send, data } = fixture();
    if (kind === 'internal') data.thread.notes[0].internal = true;
    if (kind === 'confidential') data.thread.notes[1].confidential = true;
    if (kind === 'unverified') {
      delete data.thread.notes[1].internal;
      delete data.thread.notes[1].confidential;
    }
    if (kind === 'access') data.access.note.internal = true;
    await expect(send()).rejects.toMatchObject({ reason: 'private' });
    expect(data.writes).toHaveLength(0);
  },
);

it.each(['resolve', 'create'])('requires %s permission', async (kind) => {
  const { send, data } = fixture();
  if (kind === 'resolve') data.access.note.userPermissions.resolveNote = false;
  if (kind === 'create')
    data.access.project.userPermissions.createIssue = false;
  await expect(send()).rejects.toMatchObject({ reason: 'denied' });
  expect(data.writes).toHaveLength(0);
});

it.each(['open', 'unknown'] as const)(
  'retains the issue number when resolution is %s',
  async (resolution) => {
    const { send, data } = fixture();
    data.result = resolution;
    await expect(send()).resolves.toMatchObject({ iid: 53, resolution });
    expect(data.writes).toHaveLength(1);
  },
);

it.each(['network', 'project', 'status'])(
  'never retries an uncertain %s response',
  async (kind) => {
    const { send, data } = fixture();
    if (kind === 'network') data.result = 'network';
    if (kind === 'project') data.issue.project_id = 41;
    if (kind === 'status') data.postStatus = 502;
    await expect(send()).rejects.toMatchObject({ reason: 'uncertain' });
    expect(data.writes).toHaveLength(1);
  },
);
