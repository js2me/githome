import { expect, it } from 'vitest';
import { type Related, relatedLink } from './related';

const item: Related = {
  scope: {
    connection: {
      id: 'one',
      gitlabUrl: 'https://git.example/forge',
      gitToken: 'fixture',
    },
    id: 8,
    kind: 'projects',
    fullPath: 'team/app',
  },
  filter: 'labels',
  name: 'triage::a & b + #1',
};
it('links to GitLab filtered results under the configured base URL', () => {
  const url = new URL(relatedLink(item, 'closed') ?? '');
  expect(url.pathname).toBe('/forge/team/app/-/issues');
  expect(url.searchParams.get('label_name[]')).toBe(item.name);
  expect(url.searchParams.get('state')).toBe('closed');
  const group = new URL(
    relatedLink(
      {
        ...item,
        filter: 'milestone',
        scope: { ...item.scope, kind: 'groups' },
      },
      'merges',
    ) ?? '',
  );
  expect(group.pathname).toBe('/forge/groups/team/app/-/merge_requests');
  expect(group.searchParams.get('milestone_title')).toBe(item.name);
  expect(group.searchParams.get('state')).toBe('opened');
});
it.each([
  'https://u:secret@git.example',
  'https://git.example/?secret',
  'https://git.example/#token',
])(
  'does not copy credentials or query data into resource links',
  (gitlabUrl) => {
    expect(
      relatedLink(
        {
          ...item,
          scope: {
            ...item.scope,
            connection: { ...item.scope.connection, gitlabUrl },
          },
        },
        'issues',
      ),
    ).toBeUndefined();
  },
);
