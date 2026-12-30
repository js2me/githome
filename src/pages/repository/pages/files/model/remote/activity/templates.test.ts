import { afterEach, expect, it, vi } from 'vitest';
import { fileTemplateId } from '@/shared/api/gitlab/endpoints/repository/activity/templates';
import { matchingBranches } from '../branches';
import { FileTemplates, fileTemplateKind } from './templates';

afterEach(() => vi.unstubAllGlobals());

it('uses three calendar months at the end of a leap-year month and ignores unknown dates', () => {
  const now = new Date('2024-05-31T12:30:00.000Z');
  const row = (date: string) => ({
    name: `Topic/${date}`,
    commit: {
      id: 'abc',
      short_id: 'abc',
      title: 'Test',
      author_name: 'Author',
      committed_date: date,
    },
  });
  const active = row('2024-02-29T12:30:00Z');
  const stale = row('2024-02-29T12:29:59.999Z');
  const items = [active, stale, row('invalid'), { name: 'Topic/unknown' }];
  expect(matchingBranches(items, 'topic', 'active', now)).toEqual([active]);
  expect(matchingBranches(items, 'topic', 'stale', now)).toEqual([stale]);
  expect(matchingBranches(items, 'other', 'stale', now)).toEqual([]);
  expect(matchingBranches(items, '', 'all', now)).toEqual(items);
});

it('uses the exact basename for GitLab file template categories', () => {
  expect(
    ['a/.gitignore', '.gitlab-ci.yml', 'LICENSE', 'b/Dockerfile'].map(
      fileTemplateKind,
    ),
  ).toEqual(['gitignores', 'gitlab_ci_ymls', 'licenses', 'dockerfiles']);
  for (const path of [
    'LICENSE ',
    '.gitignore.bak',
    'dockerfile',
    'Dockerfile/subfile',
    '',
  ])
    expect(fileTemplateKind(path)).toBeUndefined();
});

it('aborts stale template loads and does not overwrite newer data when the first response arrives late', async () => {
  const first = { key: 'first', name: 'First' };
  const second = { key: 'second', name: 'Second' };
  const pending = Promise.withResolvers<Response>();
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json([first, second]))
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(Response.json({ content: 'New template' }));
  vi.stubGlobal('fetch', fetch);
  const templates = new FileTemplates(
    {
      id: 'test',
      gitlabUrl: 'https://gitlab.example.com',
      gitToken: 'fixture',
    },
    12,
    'licenses',
  );
  await templates.load();
  const old = templates.load(fileTemplateId(first));
  await templates.load(fileTemplateId(second));
  expect(fetch.mock.calls[1][1]?.signal?.aborted).toBe(true);
  pending.resolve(Response.json({ content: 'Old template' }));
  await old;
  expect(templates.content).toBe('New template');
  expect(templates.failed).toBe(false);
  expect(templates.loading).toBe(false);
  templates.dispose();
});
