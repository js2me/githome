import { afterEach, expect, it, vi } from 'vitest';
import { verifyEdit } from '@/shared/api/gitlab/endpoints/projects/edits/guard';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';
import { accessSummary } from '../../model/features/access';
import { unconfirmedSettings } from '../../model/features/summary';
import { buildFields } from '../../model/fields';
import { topicUrl } from './explore';

const project: Resource = {
  id: 77,
  kind: 'projects',
  fullPath: 'team/portal',
  path: 'portal',
  name: 'Portal',
  visibility: 'private',
  description: '',
  topics: ['web', 'product'],
  pending: false,
};
const connection = {
  id: 'acct',
  provider: 'gitlab',
  gitlabUrl: 'https://git.example',
  gitToken: 'fixture',
} as const;
const signal = new AbortController().signal;
function form(selected: string, draft: string) {
  const input = new FormData();
  for (const key of ['name', 'description', 'visibility', 'path'] as const)
    input.set(key, project[key]);
  input.set('topics', draft);
  input.set('topicValues', selected);
  return input;
}
afterEach(() => vi.unstubAllGlobals());
it('includes uncommitted names, explicit clearing and only project fields', () => {
  const values = form('web,git', 'git, ios');
  expect(buildFields('edit', project, values)).toEqual({
    topics: ['web', 'git', 'ios'],
  });
  expect(buildFields('createProject', undefined, values).topics).toEqual([
    'web',
    'git',
    'ios',
  ]);
  expect(buildFields('edit', project, form('', ''))).toEqual({ topics: [] });
  expect(
    buildFields('createProject', undefined, form('', '')),
  ).not.toHaveProperty('topics');
  expect(buildFields('createGroup', undefined, values)).not.toHaveProperty(
    'topics',
  );
  expect(buildFields('fork', project, values)).not.toHaveProperty('topics');
  expect(() => buildFields('edit', project, form('Product,web', ''))).toThrow();
});
it('shows public names in the confirmation and warns about ignored updates independently of ordering', () => {
  const change = { topics: ['Web', 'product', 'new'] };
  const summary = accessSummary(project, change);
  expect(summary.rows).toHaveLength(1);
  expect(summary.hints).toHaveLength(1);
  expect(unconfirmedSettings(project, change)).toEqual(change);
  expect(
    unconfirmedSettings(
      { ...project, topics: ['new', 'web', 'product'] },
      change,
    ),
  ).toEqual({});
});
it('checks fresh edit rights even without a previous GraphQL grant', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json({
      data: { subject: { id: 'gid://gitlab/Project/77', userPermissions: {} } },
    }),
  );
  await expect(
    verifyEdit(connection, project, project, { topics: [] }, signal),
  ).rejects.toMatchObject({ key: 'management.editAccessChanged' });
});
it('rejects a replaced list or invalid names without a write', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(
    verifyEdit(
      connection,
      project,
      { ...project, topics: ['other'] },
      { topics: [] },
      signal,
    ),
  ).rejects.toMatchObject({ key: 'management.editConflict' });
  await expect(
    verifyEdit(connection, project, project, { topics: ['foo,bar'] }, signal),
  ).rejects.toMatchObject({ key: 'projectTopics.invalid' });
  expect(fetch).not.toHaveBeenCalled();
});
it('encodes one topic segment on the active GitLab base with no feed token or query', () => {
  expect(topicUrl('https://git.example/root', 'C# +')).toBe(
    'https://git.example/root/explore/projects/topics/C%23%20%2B',
  );
  expect(topicUrl('https://git.example', 'a/b')).toBe(
    'https://git.example/explore/projects/topics/a%2Fb',
  );
  expect(topicUrl('https://git.example?token=x', 'web')).toBeUndefined();
  expect(topicUrl('https://user:pass@git.example', 'web')).toBeUndefined();
  expect(topicUrl('https://git.example', '..')).toBeUndefined();
});
