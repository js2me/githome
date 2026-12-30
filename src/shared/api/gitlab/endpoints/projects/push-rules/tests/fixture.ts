import { vi } from 'vitest';
import { type PushScope, restricted } from '../rules';

export const project: PushScope = {
  connection: {
    id: 'acct',
    provider: 'gitlab',
    gitlabUrl: 'https://git.example',
    gitToken: 'fixture',
  },
  id: 7,
  kind: 'projects',
  fullPath: 'team/app',
};
export const group: PushScope = {
  ...project,
  id: 4,
  kind: 'groups',
  fullPath: 'team',
};
export const signal = new AbortController().signal;
export const date = 'Wed, 30 Dec 2026 12:00:00 GMT';
export function rule(scope: PushScope): Record<string, unknown> {
  return {
    id: 321,
    created_at: '2026-11-30T14:00:00Z',
    ...(scope.kind === 'projects' && { project_id: scope.id }),
    deny_delete_tag: false,
    member_check: false,
    prevent_secrets: true,
    max_file_size: 25,
    commit_committer_check: null,
    commit_committer_name_check: false,
    reject_unsigned_commits: true,
    reject_non_dco_commits: null,
    commit_message_regex: null,
    commit_message_negative_regex: null,
    branch_name_regex: null,
    author_email_regex: null,
    file_name_regex: null,
  };
}
export function fixture(scope: PushScope = project) {
  const root = scope.kind === 'groups';
  const state = {
    actor: 'gid://gitlab/User/41',
    id: scope.id,
    fullPath: scope.fullPath,
    licensePath: scope.fullPath,
    level: 40,
    admin: false,
    read: true,
    pending: false,
    archived: false,
    available: true,
    extra: [...restricted],
    rule: rule(scope) as Record<string, unknown> | null,
    before: () => {},
    after: () => {},
    ignore: false,
    literal: false,
    date,
    readStatus: 0,
    writeStatus: 0,
  };
  const writes: {
    body: unknown;
    path: string;
    method: string;
    date: string | null;
    redirect?: string;
  }[] = [];
  function access() {
    const license = {
      fullPath: state.licensePath,
      push: { available: state.available },
      ...Object.fromEntries(
        restricted.map((key) => [
          key,
          { available: state.extra.includes(key) },
        ]),
      ),
    };
    return {
      currentUser: { id: state.actor },
      subject: {
        id: `gid://gitlab/${root ? 'Group' : 'Project'}/${state.id}`,
        fullPath: state.fullPath,
        archived: state.archived,
        markedForDeletion: state.pending,
        userPermissions: { read: state.read, adminAllResources: state.admin },
        maxAccessLevel: { integerValue: state.level },
        ...(!root && license),
      },
      ...(root && { license }),
    };
  }
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const uri = new URL(url, 'https://git.example');
    if (uri.pathname.endsWith('/api/graphql'))
      return Response.json({ data: access() });
    const path = uri.pathname.split('/api/v4')[1];
    const method = init.method ?? 'GET';
    if (method === 'GET') {
      state.before();
      if (state.readStatus)
        return Response.json(
          { message: 'Not available' },
          { status: state.readStatus },
        );
      if (!state.rule && root)
        return Response.json({ message: '404 Not Found' }, { status: 404 });
      return Response.json(state.rule ?? (state.literal ? 'null' : null), {
        headers: { Date: state.date },
      });
    }
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    writes.push({
      body,
      method,
      path,
      date: new Headers(init.headers).get('If-Unmodified-Since'),
      redirect: init.redirect,
    });
    if (state.writeStatus)
      return Response.json({}, { status: state.writeStatus });
    if (!state.ignore)
      state.rule =
        method === 'DELETE'
          ? null
          : { ...(state.rule ?? rule(scope)), ...body };
    state.after();
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json(state.rule, { status: method === 'POST' ? 201 : 200 });
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, writes, state };
}
