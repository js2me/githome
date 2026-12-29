import { afterEach, expect, it, vi } from 'vitest';
import { createMergeRequest, manageMergeRequest } from './actions';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example.com',
  gitToken: 'test',
};
const fetchMock = () => {
  const fetch =
    vi.fn<(_url: string, _request: RequestInit) => Promise<Response>>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('uses the source project for cross-project creation, then the target project and IID for updates', async () => {
  const fetch = fetchMock()
    .mockResolvedValueOnce(Response.json({ project_id: 2, iid: 11 }))
    .mockResolvedValueOnce(Response.json({ state: 'opened' }));
  const fields = {
    source_branch: 'feat',
    target_branch: 'main',
    target_project_id: 2,
    title: 'Demo',
  };
  const created = await createMergeRequest(connection, 7, fields);
  await manageMergeRequest(connection, created.project_id ?? 0, created.iid, {
    type: 'edit',
    fields: { state_event: 'reopen' },
  });
  expect(fetch).toHaveBeenNthCalledWith(
    1,
    expect.stringMatching(/\/projects\/7\/merge_requests$/),
    expect.objectContaining({ method: 'POST', body: JSON.stringify(fields) }),
  );
  expect(fetch).toHaveBeenNthCalledWith(
    2,
    expect.stringMatching(/\/projects\/2\/merge_requests\/11$/),
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ state_event: 'reopen' }),
    }),
  );
});

it('handles no-content deletion and an existing to-do without parsing JSON', async () => {
  const fetch = fetchMock()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(new Response(null, { status: 304 }));
  await manageMergeRequest(connection, 4, 3, { type: 'delete' });
  await manageMergeRequest(connection, 4, 2, { type: 'todo' });
  expect(fetch).toHaveBeenNthCalledWith(
    1,
    expect.stringMatching(/\/projects\/4\/merge_requests\/3$/),
    expect.objectContaining({ method: 'DELETE' }),
  );
  expect(fetch).toHaveBeenNthCalledWith(
    2,
    expect.stringMatching(/\/projects\/4\/merge_requests\/2\/todo$/),
    expect.objectContaining({ method: 'POST' }),
  );
});

it('polls queued rebase without repeating the mutation and preserves the server failure', async () => {
  vi.useFakeTimers();
  const fetch = fetchMock()
    .mockResolvedValueOnce(
      Response.json({ rebase_in_progress: true }, { status: 202 }),
    )
    .mockResolvedValueOnce(Response.json({ rebase_in_progress: true }))
    .mockResolvedValueOnce(
      Response.json({ rebase_in_progress: false, merge_error: 'Conflict' }),
    );
  const result = manageMergeRequest(connection, 1, 7, {
    type: 'rebase',
    skipCI: true,
  });
  await vi.advanceTimersByTimeAsync(2100);
  expect(await result).toMatchObject({ merge_error: 'Conflict' });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch).toHaveBeenNthCalledWith(
    1,
    expect.stringMatching(/\/7\/rebase$/),
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ skip_ci: true }),
    }),
  );
  expect(
    fetch.mock.calls
      .slice(1)
      .every(([url]) => url.includes('include_rebase_in_progress=true')),
  ).toBe(true);
});
