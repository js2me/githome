import { afterEach, expect, it, vi } from 'vitest';
import { findMyTodo, finishMyTodo } from './my-todo';

const connection = {
  id: 'private',
  gitlabUrl: 'https://gitlab.test/sub',
  gitToken: 'fixture',
};
const target = {
  projectId: 20,
  projectPath: 'team/sub/project',
  iid: 3,
  mergeRequestId: 51,
  userId: 4,
};
const actor = { id: 'gid://gitlab/User/4' };
const mine = {
  id: 'gid://gitlab/Todo/8',
  action: 'marked',
  state: 'pending',
  note: null,
  author: actor,
};
const signal = new AbortController().signal;
const response = (nodes: unknown[], cursor: string | null = null) =>
  Response.json({
    data: {
      currentUser: actor,
      project: {
        id: 'gid://gitlab/Project/20',
        mergeRequest: {
          id: '51',
          iid: '3',
          currentUserTodos: {
            nodes,
            pageInfo: { hasNextPage: !!cursor, endCursor: cursor },
          },
        },
      },
    },
  });
const request = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

it('looks only at personal MR reminders, following GraphQL pagination', async () => {
  const fetch = request()
    .mockResolvedValueOnce(
      response(
        [
          { ...mine, action: 'mentioned' },
          { ...mine, action: 'review_requested' },
          { ...mine, note: { id: 'gid://gitlab/Note/7' } },
          { ...mine, state: 'done' },
          { ...mine, author: { id: 'gid://gitlab/User/5' } },
        ],
        'next',
      ),
    )
    .mockResolvedValueOnce(response([mine]));
  expect(await findMyTodo(connection, target, signal)).toBe(8);
  expect(fetch).toHaveBeenCalledTimes(2);
  const body = JSON.parse(String(fetch.mock.calls[1][1]?.body));
  expect(body.query).toContain('currentUserTodos(state: pending');
  expect(body.variables).toEqual({
    path: target.projectPath,
    iid: '3',
    after: 'next',
  });
});

it('revalidates a numeric GraphQL ID before completing exactly one to-do', async () => {
  const fetch = request()
    .mockResolvedValueOnce(response([{ ...mine, id: '8' }]))
    .mockResolvedValueOnce(Response.json({ id: 8, state: 'done' }));
  await finishMyTodo(connection, target, 8, signal, () => true);
  expect(fetch).toHaveBeenLastCalledWith(
    expect.stringMatching(/\/sub\/api\/v4\/todos\/8\/mark_as_done$/),
    expect.objectContaining({ method: 'POST', redirect: 'error', signal }),
  );
});

it.each([{ projectId: 21 }, { iid: 4 }, { mergeRequestId: 52 }, { userId: 5 }])(
  'rejects a different account, project or MR %j',
  async (other) => {
    const fetch = request().mockResolvedValueOnce(response([mine]));
    await expect(
      finishMyTodo(connection, { ...target, ...other }, 8, signal, () => true),
    ).rejects.toThrow();
    expect(fetch).toHaveBeenCalledOnce();
  },
);

it.each(['9', 'gid://gitlab/User/8', '8/mark_as_done', '9007199254740993'])(
  'rejects a replacement or unsafe to-do ID %s',
  async (id) => {
    const fetch = request().mockResolvedValueOnce(response([{ ...mine, id }]));
    await expect(
      finishMyTodo(connection, target, 8, signal, () => true),
    ).rejects.toThrow();
    expect(fetch).toHaveBeenCalledOnce();
  },
);

it('stops after navigation or a repeated cursor without posting a mutation', async () => {
  const fetch = request()
    .mockResolvedValueOnce(response([mine]))
    .mockResolvedValueOnce(response([], 'dup'))
    .mockResolvedValueOnce(response([], 'dup'));
  const current = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
  await expect(
    finishMyTodo(connection, target, 8, signal, current),
  ).rejects.toThrow();
  await expect(
    finishMyTodo(connection, target, 8, signal, () => true),
  ).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(
    fetch.mock.calls.every(([url]) => String(url).endsWith('/api/graphql')),
  ).toBe(true);
});
