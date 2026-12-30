import { vi } from 'vitest';
import type { LabelScope } from '../contracts';

export const project: LabelScope = {
  connection: {
    id: 'acct',
    provider: 'gitlab',
    gitlabUrl: 'https://git.example',
    gitToken: 'fixture',
  },
  kind: 'projects',
  id: 7,
  fullPath: 'team/app',
};
export const group: LabelScope = {
  ...project,
  id: 3,
  kind: 'groups',
  fullPath: 'team',
};
export const signal = new AbortController().signal;
export const local = {
  id: 11,
  name: 'triage',
  color: '#d54149',
  subscribed: false,
  archived: false,
  description: null,
};
export const parent = { ...local, id: 20, color: '#4466cc' };

export function fixture() {
  const state = {
    actor: 'gid://gitlab/User/41',
    level: 15,
    parentLevel: 20,
    admin: false,
    create: true,
    manage: true,
    read: true,
    archived: false,
    pending: false,
    locked: false,
    missingOwner: false,
    wrong: false,
    lockId: 0,
    project: [{ ...local, priority: 0 }] as Record<string, unknown>[],
    group: [{ ...parent }] as Record<string, unknown>[],
    ancestors: [] as Record<string, unknown>[],
    count: 3,
    before: () => {},
    after: () => {},
    ownMismatch: false,
    writeStatus: 200,
    readStatus: 200,
  };
  const reads: URL[] = [];
  const writes: {
    path: string;
    method?: string;
    body?: unknown;
    redirect?: string;
  }[] = [];
  function access(isGroup: boolean) {
    const owner = {
      id: 'gid://gitlab/Group/3',
      fullPath: 'team',
      archived: false,
      markedForDeletion: false,
      userPermissions: { read: true },
      maxAccessLevel: { integerValue: state.parentLevel },
    };
    return {
      currentUser: { id: state.actor },
      subject: {
        id: isGroup ? 'gid://gitlab/Group/3' : 'gid://gitlab/Project/7',
        fullPath: state.wrong
          ? 'other'
          : isGroup
            ? group.fullPath
            : project.fullPath,
        archived: state.archived,
        markedForDeletion: state.pending,
        userPermissions: {
          read: state.read,
          createLabel: state.create,
          adminAllResources: state.admin,
        },
        maxAccessLevel: { integerValue: state.level },
        owner: isGroup || state.missingOwner ? undefined : owner,
      },
      grants: {
        fullPath: group.fullPath,
        userPermissions: {
          createLabel: state.create,
          adminLabel: state.manage,
        },
      },
    };
  }
  function graphql(body: {
    query: string;
    variables: { title: string; path: string };
  }) {
    const isGroup = body.variables.path === group.fullPath;
    const data = access(isGroup);
    if (body.query.includes('LabelLock')) {
      const item = (isGroup ? state.group : state.project).find(
        (row) => row.name === body.variables.title,
      );
      const nodes = item
        ? [
            {
              id: `gid://gitlab/Label/${state.lockId || item.id}`,
              title: item.name,
              lockOnMerge: state.locked,
            },
          ]
        : [];
      return Response.json({
        data: { ...data, subject: { ...data.subject, labels: { nodes } } },
      });
    }
    return Response.json({ data });
  }
  function read(url: URL, path: string) {
    reads.push(url);
    state.before();
    const all = url.searchParams.get('include_ancestor_groups') === 'true';
    const data = path.startsWith('/groups/')
      ? [...state.group, ...(all ? state.ancestors : [])]
      : [
          ...state.project.map((row) => ({ is_project_label: true, ...row })),
          ...(all
            ? state.group.map((row) => ({
                ...row,
                priority: null,
                is_project_label: false,
              }))
            : []),
        ];
    const page = Number(url.searchParams.get('page'));
    const rows = data.slice(page - 1, page).map((item) => ({
      ...item,
      ...(!all && state.ownMismatch && { name: 'changed' }),
      ...(all && { open_issues_count: state.count }),
    }));
    return Response.json(rows, {
      status: state.readStatus,
      headers: { 'X-Page': String(page), 'X-Total-Pages': String(data.length) },
    });
  }
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const parsed = new URL(url, 'https://git.example');
    const path = parsed.pathname.split('/api/v4')[1];
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (parsed.pathname.endsWith('/api/graphql')) return graphql(body);
    if ((init.method ?? 'GET') === 'GET') return read(parsed, path);
    writes.push({ path, body, method: init.method, redirect: init.redirect });
    state.after();
    return new Response(null, { status: state.writeStatus });
  });
  vi.stubGlobal('fetch', fetch);
  return { state, writes, reads, fetch };
}
