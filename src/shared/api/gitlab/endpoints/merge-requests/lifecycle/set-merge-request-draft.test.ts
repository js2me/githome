import { afterEach, expect, it, vi } from 'vitest';
import { setMergeRequestDraft } from './set-merge-request-draft';

const connection = {
  id: 'fixture',
  gitlabUrl: 'https://gitlab.example.com',
  gitToken: 'fixture',
};

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['NOVA-8180: Refactor', true, 'Draft: NOVA-8180: Refactor'],
  ['Draft: NOVA-8180: Refactor', false, 'NOVA-8180: Refactor'],
  ['[Draft] Refactor', false, 'Refactor'],
  ['(draft)Refactor', false, 'Refactor'],
  ['WIP: Refactor', false, 'Refactor'],
  ['Draft: [WIP] Refactor', false, 'Refactor'],
])('updates the title %s with draft=%s', async (title, draft, expected) => {
  const updated = { title: expected, draft, work_in_progress: draft };
  const fetch = vi.fn(async (_url: string, _request: RequestInit) =>
    Response.json(updated),
  );
  vi.stubGlobal('fetch', fetch);

  await expect(
    setMergeRequestDraft(connection, 12, 42, title, draft),
  ).resolves.toEqual(updated);

  const [url, request] = fetch.mock.calls[0];
  expect(url).toMatch(/\/api\/v4\/projects\/12\/merge_requests\/42$/);
  expect(request.method).toBe('PUT');
  expect(JSON.parse(String(request.body))).toEqual({ title: expected });
});
