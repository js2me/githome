import { vi } from 'vitest';
import type { EmailScope, Level } from '../contracts';

export const project: EmailScope = {
  connection: {
    id: 'acct',
    gitlabUrl: 'https://git.example',
    provider: 'gitlab',
    gitToken: 'fixture-token',
  },
  kind: 'projects',
  id: 77,
  fullPath: 'org/team/project',
};
export const group: EmailScope = {
  ...project,
  id: 8,
  kind: 'groups',
  fullPath: 'org/team',
};
export const signal = new AbortController().signal;
export function fixture(scope: EmailScope = project) {
  const root = scope.kind === 'groups';
  const state = {
    actor: 'gid://gitlab/User/42',
    id: scope.id,
    fullPath: scope.fullPath,
    marked: false,
    muted: false,
    level: 'global' as Level,
    events: {
      new_note: null,
      new_issue: true,
      failed_pipeline: false,
      fixed_pipeline: null,
      service_account_failed_pipeline: true,
      ...(root ? { new_epic: null } : { approver: null }),
      extra: 'secret-value',
      notification_email: 'hidden@example.test',
    } as Record<string, unknown>,
    team: 'global' as Level,
    org: 'participating' as Level,
    hidden: false,
    wrongParent: false,
    limited: false,
    readStatus: 0,
    writeStatus: 0,
    ignore: false,
    before: () => {},
    after: () => {},
    throwRead: false,
    throwWrite: false,
  };
  const writes: {
    path: string;
    method: string;
    redirect?: string;
    body: unknown;
  }[] = [];
  const reads: string[] = [];
  const graph = (query: string) => {
    if (state.limited && query.includes('parent'))
      return { errors: [{ message: 'hidden@example.test' }] };
    const org = {
      id: 'gid://gitlab/Group/4',
      fullPath: 'org',
      emailsEnabled: true,
    };
    const team = {
      id: 'gid://gitlab/Group/8',
      fullPath: state.wrongParent ? 'org/else' : 'org/team',
      emailsEnabled: true,
      parent: org,
    };
    return {
      data: {
        currentUser: { id: state.actor },
        subject: {
          id: `gid://gitlab/${root ? 'Group' : 'Project'}/${state.id}`,
          fullPath: state.fullPath,
          emailsEnabled: !state.muted,
          markedForDeletion: state.marked,
          parent:
            state.hidden || !query.includes('parent')
              ? null
              : root
                ? org
                : team,
        },
      },
    };
  };
  const preferences = () => ({
    level: state.level,
    ...(state.level === 'custom' && { events: state.events }),
    notification_email: 'hidden@example.test',
  });
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const uri = new URL(url, 'https://git.example');
    const path = uri.pathname.split('/api/v4')[1];
    const method = init.method ?? 'GET';
    const body = JSON.parse(String(init.body ?? '{}'));
    if (uri.pathname.endsWith('/api/graphql'))
      return Response.json(graph(body.query));
    if (method === 'GET') {
      reads.push(path);
      state.before();
      if (state.throwRead) throw new Error('hidden@example.test');
      if (state.readStatus)
        return Response.json(
          { message: 'hidden@example.test' },
          { status: state.readStatus },
        );
      if (path === '/groups/4/notification_settings')
        return Response.json({ level: state.org });
      if (path === '/groups/8/notification_settings' && !root)
        return Response.json({ level: state.team });
      return Response.json(preferences());
    }
    writes.push({ path, method, body, redirect: init.redirect });
    if (state.throwWrite) throw new Error('hidden@example.test');
    if (state.writeStatus)
      return Response.json(
        { message: 'hidden@example.test' },
        { status: state.writeStatus },
      );
    if (!state.ignore) {
      if (body.level) state.level = body.level;
      else Object.assign(state.events, body);
    }
    const result = Response.json(preferences());
    state.after();
    return result;
  });
  vi.stubGlobal('fetch', fetch);
  return { state, fetch, reads, writes };
}
