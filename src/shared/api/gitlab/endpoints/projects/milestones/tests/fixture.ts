import { vi } from 'vitest';
import type { PlanningScope } from '../../planning/scope';

export const project: PlanningScope = {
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
export const group: PlanningScope = {
  ...project,
  id: 3,
  kind: 'groups',
  fullPath: 'team',
};
export const signal = new AbortController().signal;
const common = {
  description: null,
  updated_at: '2026-06-01T12:00:00Z',
  state: 'active',
  expired: false,
};
export const local = {
  ...common,
  id: 11,
  iid: 1,
  project_id: 7,
  title: 'Version 2',
  start_date: '2026-01-01',
  due_date: '2026-01-31',
};
export const parent = {
  ...common,
  id: 21,
  iid: 2,
  group_id: 3,
  title: 'Team',
  start_date: null,
  due_date: null,
};
export function fixture() {
  const state = {
    actor: 'gid://gitlab/User/42',
    level: 15,
    parentLevel: 15,
    admin: false,
    pending: false,
    archived: false,
    read: true,
    wrongPath: false,
    missingParent: false,
    ownerId: 3,
    project: [{ ...local }] as Record<string, unknown>[],
    group: [{ ...parent }] as Record<string, unknown>[],
    descendants: [] as Record<string, unknown>[],
    writeStatus: 200,
    readStatus: 200,
    resultId: 0,
    stats: { totalIssuesCount: 9, closedIssuesCount: 5 },
    before: () => {},
    after: () => {},
  };
  const reads: URL[] = [];
  const writes: {
    path: string;
    method?: string;
    body?: unknown;
    redirect?: string;
  }[] = [];
  function graphql(query: string, path: string) {
    const isGroup = path === group.fullPath;
    const currentUser = { id: state.actor };
    if (query.includes('MilestoneProgress'))
      return {
        currentUser,
        milestone: {
          id: 'gid://gitlab/Milestone/11',
          title: local.title,
          project: { id: 'gid://gitlab/Project/7' },
          stats: state.stats,
        },
      };
    return {
      currentUser,
      subject: {
        id: isGroup ? 'gid://gitlab/Group/3' : 'gid://gitlab/Project/7',
        fullPath: state.wrongPath ? 'other' : path,
        archived: state.archived,
        markedForDeletion: state.pending,
        maxAccessLevel: { integerValue: state.level },
        userPermissions: { read: state.read, adminAllResources: state.admin },
        owner:
          isGroup || state.missingParent
            ? undefined
            : {
                id: `gid://gitlab/Group/${state.ownerId}`,
                fullPath: 'team',
                archived: false,
                markedForDeletion: false,
                userPermissions: { read: true },
                maxAccessLevel: { integerValue: state.parentLevel },
              },
      },
    };
  }
  function read(url: URL, path: string) {
    reads.push(url);
    state.before();
    const group = path.startsWith('/groups/');
    const search = url.searchParams;
    const title = search.get('title');
    const page = Number(search.get('page'));
    const data = group ? [...state.group] : [...state.project];
    if (!group && search.get('include_ancestors') === 'true')
      data.push(...state.group);
    if (group && search.get('include_descendants') === 'true')
      data.push(...state.descendants);
    const rows = title ? data.filter((item) => item.title === title) : data;
    return Response.json(rows.slice(page - 1, page), {
      status: state.readStatus,
      headers: { 'X-Page': String(page), 'X-Total-Pages': String(rows.length) },
    });
  }
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const parsed = new URL(url, 'https://git.example');
    const path = parsed.pathname.split('/api/v4')[1];
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (parsed.pathname.endsWith('/api/graphql'))
      return Response.json({ data: graphql(body.query, body.variables.path) });
    if ((init.method ?? 'GET') === 'GET') return read(parsed, path);
    writes.push({ path, body, method: init.method, redirect: init.redirect });
    state.after();
    return state.resultId
      ? Response.json({ id: state.resultId }, { status: state.writeStatus })
      : new Response(null, { status: state.writeStatus });
  });
  vi.stubGlobal('fetch', fetch);
  return { state, writes, reads, fetch };
}
