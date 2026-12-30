import { afterEach, expect, it, vi } from 'vitest';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { TemplateLibrary } from './catalog';
import { DescriptionDraft } from './description';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example.com',
  gitToken: 'fixture',
};
const project = {
  id: 5,
  name: 'demo',
  path_with_namespace: 'fork/demo',
  web_url: 'https://gitlab.example.com/fork/demo',
};
const file = { key: 'DEFAULT', name: 'DEFAULT' };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('prefers project settings over the first case-insensitive Default file and keeps separate fork catalogs', async () => {
  const signal = new AbortController().signal;
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementation(async (url) => {
      if (String(url).endsWith('/projects/7'))
        return Response.json({ id: 7, merge_requests_template: 'Upstream' });
      if (String(url).endsWith('/merge_requests/DEFAULT'))
        return Response.json({ content: 'Fork default' });
      return Response.json([file, { key: 'Default.md', name: 'Default.md' }]);
    });
  vi.stubGlobal('fetch', fetch);
  const library = new TemplateLibrary(connection, project);
  const own = await library.forProject(5, signal);
  const upstream = await library.forProject(7, signal);
  expect(own.choices).toHaveLength(2);
  expect(upstream.choices).toHaveLength(3);
  expect(own.choices[0].id).not.toBe(upstream.choices[1].id);
  expect(await upstream.preferred?.read()).toBe('Upstream');
  expect(await own.preferred?.read()).toBe('Fork default');
  expect(await (await library.forProject(5, signal)).preferred?.read()).toBe(
    'Fork default',
  );
  expect(fetch).toHaveBeenCalledTimes(4);
});

it('keeps project defaults when repository templates are forbidden', async () => {
  const signal = new AbortController().signal;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({}, { status: 403 })),
  );
  const library = new TemplateLibrary(connection, {
    ...project,
    merge_requests_template: 'Settings',
  });
  expect(await (await library.forProject(5, signal)).preferred?.read()).toBe(
    'Settings',
  );
});

it('expires stalled optional reads and lets the next load use a fresh signal', async () => {
  const signal = new AbortController().signal;
  const deadline = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal);
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementationOnce(async (_, init) => {
      init?.signal?.throwIfAborted();
      return new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason),
        ),
      );
    })
    .mockResolvedValueOnce(Response.json({}, { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  const library = new TemplateLibrary(connection, project);
  const first = library.forProject(project.id, signal);
  deadline.abort(new DOMException('Timed out', 'TimeoutError'));
  await expect(first).rejects.toMatchObject({ name: 'TimeoutError' });
  const result = await library.forProject(project.id, signal);
  expect(result.choices).toEqual([]);
  expect(result.preferred).toBeUndefined();
  expect(signal.aborted).toBe(false);
});

it('only prefills an untouched new description, even after the user clears it', () => {
  const draft = new DescriptionDraft();
  draft.prefill('Initial\r\n', 'one');
  expect(draft.text).toBe('Initial\n');
  expect(draft.initial).toBe(draft.text);
  draft.edit('Personal');
  draft.prefill('Slow server');
  expect(draft.text).toBe('Personal');
  draft.edit('');
  draft.prefill('Unexpected');
  expect(draft.text).toBe('');
  expect(draft.initial).toBe('Initial\n');
  const edit = new DescriptionDraft({
    description: 'Existing',
  } as GitLabMergeRequestDC);
  edit.prefill('Should not overwrite');
  expect(edit.text).toBe('Existing');
  edit.apply('Confirmed');
  expect(edit.text).toBe('Confirmed');
  expect(edit.initial).toBe('Existing');
});
