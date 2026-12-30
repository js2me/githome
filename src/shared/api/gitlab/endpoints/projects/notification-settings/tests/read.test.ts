import { afterEach, expect, it, vi } from 'vitest';
import {
  type EmailScope,
  eventNames,
  levels,
  parsePreferences,
} from '../contracts';
import { readEmailSettings, resolveInheritance } from '../read';
import { fixture, group, project, signal } from './fixture';

afterEach(() => vi.unstubAllGlobals());
it.each([project, group])(
  'reads personal preferences independently of administrative roles in $kind',
  async (scope) => {
    const { state, fetch, reads } = fixture(scope);
    state.level = 'custom';
    const report = await readEmailSettings(scope, signal);
    const graph = JSON.parse(String(fetch.mock.calls[0][1]?.body));
    expect(graph.variables).toEqual({ path: scope.fullPath });
    expect(graph.query).toContain('currentUser { id }');
    expect(graph.query).not.toMatch(
      /notificationEmail|adminAllResources|maxAccessLevel/,
    );
    expect(reads).toEqual([`/${scope.kind}/${scope.id}/notification_settings`]);
    for (const [, init] of fetch.mock.calls)
      expect(init).toMatchObject({ redirect: 'error', cache: 'no-store' });
    expect(report.preferences).toMatchObject({
      level: 'custom',
      hasHidden: true,
      events: { new_note: null, new_issue: true, failed_pipeline: false },
    });
    expect(report.preferences.events).toHaveProperty(
      scope.kind === 'groups' ? 'new_epic' : 'approver',
      null,
    );
    expect(JSON.stringify(report)).not.toMatch(
      /hidden@example|notification_email|secret-value|fixture-token|extra/,
    );
  },
);
it('walks the nearest non-global ancestor without requesting user email or global notification settings', async () => {
  const { state, reads } = fixture();
  const report = await readEmailSettings(project, signal);
  expect(await resolveInheritance(project, report, signal)).toEqual({
    kind: 'group',
    path: 'org',
    level: 'participating',
  });
  expect(reads).toEqual([
    '/projects/77/notification_settings',
    '/groups/8/notification_settings',
    '/groups/4/notification_settings',
  ]);
  state.team = 'custom';
  state.level = 'custom';
  const preferences = await readEmailSettings(project, signal);
  state.team = 'watch';
  expect(await resolveInheritance(project, preferences, signal)).toEqual({
    kind: 'group',
    path: 'org/team',
    level: 'watch',
  });
  expect(reads.at(-1)).toBe('/groups/8/notification_settings');
  state.team = 'global';
  state.org = 'global';
  expect(await resolveInheritance(project, report, signal)).toEqual({
    kind: 'account',
  });
  expect(reads).not.toContain('/notification_settings');
});
it('resolves the account fallback of a personal project without a group request', async () => {
  const personal = { ...project, personal: true, fullPath: 'owner/demo' };
  const { fetch, reads } = fixture(personal);
  const report = await readEmailSettings(personal, signal);
  expect(await resolveInheritance(personal, report, signal)).toEqual({
    kind: 'account',
  });
  expect(reads).toHaveLength(1);
  expect(String(fetch.mock.calls[0][1]?.body)).not.toContain('parent');
});
it.each(['limited', 'hidden', 'wrongParent'] as const)(
  'does not falsely claim account inheritance for %s groups',
  async (key) => {
    const { state, reads } = fixture();
    state[key] = true;
    const report = await readEmailSettings(project, signal);
    expect(await resolveInheritance(project, report, signal)).toEqual({
      kind: 'unknown',
    });
    expect(reads).toEqual(['/projects/77/notification_settings']);
  },
);
it('keeps scoped preferences when a parent cannot be read', async () => {
  const { state } = fixture();
  const report = await readEmailSettings(project, signal);
  state.readStatus = 403;
  expect(await resolveInheritance(project, report, signal)).toEqual({
    kind: 'unknown',
  });
  expect(report.preferences.level).toBe('global');
});
it('handles a long hierarchy in bounded GraphQL queries and stops on the closest override', async () => {
  const names = Array.from({ length: 11 }, (_, i) => `team${i}`);
  const scope: EmailScope = {
    ...project,
    fullPath: `${names.join('/')}/project`,
  };
  const reads: number[] = [];
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/api/graphql')) {
      const { variables, query } = JSON.parse(String(init.body));
      calls.push(variables.path);
      const depth = variables.path.split('/').length;
      let parent: unknown = null;
      for (let n = Math.max(1, depth - 7); n < depth; n++)
        parent = {
          id: `gid://gitlab/Group/${n}`,
          fullPath: names.slice(0, n).join('/'),
          parent,
        };
      const id =
        variables.path === scope.fullPath ? 'Project/77' : `Group/${depth}`;
      expect(query.match(/emailsEnabled/g)!.length).toBeLessThanOrEqual(8);
      return Response.json({
        data: {
          currentUser: { id: 'gid://gitlab/User/1' },
          subject: {
            id: `gid://gitlab/${id}`,
            fullPath: variables.path,
            markedForDeletion: false,
            parent,
          },
        },
      });
    }
    const id = Number(url.split('/').at(-2));
    reads.push(id);
    return Response.json({ level: id === 2 ? 'mention' : 'global' });
  });
  const report = await readEmailSettings(scope, signal);
  expect(await resolveInheritance(scope, report, signal)).toEqual({
    kind: 'group',
    path: 'team0/team1',
    level: 'mention',
  });
  expect(calls).toEqual([scope.fullPath, names.slice(0, 5).join('/')]);
  expect(reads).toEqual([77, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
});
it.each([
  { actor: 'gid://gitlab/Group/4' },
  { marked: true },
  { fullPath: 'renamed' },
  { id: 87 },
])('blocks missing or changed identity %o', async (patch) => {
  const { state, reads } = fixture();
  Object.assign(state, patch);
  await expect(readEmailSettings(project, signal)).rejects.toThrow();
  expect(reads).toEqual([]);
});
it('reports delivery policy independently of the chosen level', async () => {
  const { state } = fixture(group);
  state.muted = true;
  state.level = 'watch';
  const report = await readEmailSettings(group, signal);
  expect(report.access.muted).toBe(true);
  expect(report.preferences.level).toBe('watch');
});
it('strips sensitive details from unexpected transport errors', async () => {
  const { state } = fixture();
  state.throwRead = true;
  await expect(readEmailSettings(project, signal)).rejects.toMatchObject({
    key: 'gitlabEmail.failed',
  });
  await expect(readEmailSettings(project, signal)).rejects.not.toThrow(
    /hidden@example/,
  );
});
it.each(levels)(
  'validates level %s without inferring hidden event defaults',
  (level) => {
    const parsed = parsePreferences('projects', {
      level,
      events: {
        new_note: null,
        wrong: 'private',
        new_issue: 1,
        new_epic: true,
      },
    });
    expect(parsed.events).toEqual(level === 'custom' ? { new_note: null } : {});
  },
);
it('uses all 24 distinct GitLab 19.7 CE/EE events only when returned for the appropriate source', () => {
  expect(new Set(eventNames).size).toBe(24);
  const data = {
    level: 'custom',
    events: Object.fromEntries(eventNames.map((name) => [name, null])),
  };
  for (const kind of ['projects', 'groups'] as const) {
    const { events } = parsePreferences(kind, data);
    expect(Object.keys(events)).toHaveLength(23);
    expect(events).not.toHaveProperty(
      kind === 'groups' ? 'approver' : 'new_epic',
    );
    expect(events).toHaveProperty('service_account_fixed_pipeline', null);
  }
});
it.each([
  null,
  {},
  [],
  { level: 'invalid' },
  { level: 'custom', events: [] },
  { level: 'custom' },
])('rejects unrecognized settings %o', (data) => {
  expect(() => parsePreferences('projects', data)).toThrow();
});
