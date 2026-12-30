import { expect, it } from 'vitest';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { emailScope } from './subject';

const account = {
  id: 'acct',
  gitlabUrl: 'https://git.example',
  gitToken: 'fixture',
};
const project = {
  id: 77,
  name: 'Portal',
  path_with_namespace: 'team/portal',
  web_url: 'https://git.example/team/portal',
};
const group = { id: 8, name: 'Team', full_path: 'team' };
it('offers email settings without administrative access, including read-only archives', () => {
  const guest = {
    ...project,
    archived: true,
    permissions: { project_access: { access_level: 10 } },
    emails_enabled: false,
  };
  expect(emailScope(account, guest)).toEqual({
    connection: account,
    kind: 'projects',
    id: 77,
    fullPath: 'team/portal',
    personal: false,
    muted: true,
  });
  const team = { ...group, emails_disabled: true };
  expect(emailScope(account, team)).toEqual({
    connection: account,
    kind: 'groups',
    id: 8,
    fullPath: 'team',
    personal: false,
    muted: true,
  });
  expect(
    emailScope(account, { ...project, namespace: { kind: 'user' } })?.personal,
  ).toBe(true);
});
it('does not target deleted, missing or invalid resources', () => {
  for (const data of [
    undefined,
    null,
    { ...project, id: 0 },
    { ...group, full_path: 'org//team' },
    { ...group, marked_for_deletion_at: '2026-12-30' },
    { ...project, marked_for_deletion_on: '2026-12-30' },
  ])
    expect(emailScope(account, data)).toBeUndefined();
  expect(emailScope(undefined, project)).toBeUndefined();
  const other = { ...account, provider: 'github' };
  expect(emailScope(other as GitLabConnection, project)).toBeUndefined();
});
