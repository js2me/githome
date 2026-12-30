import { vi } from 'vitest';
import type { PlanningScope } from '../../planning/scope';

export const signal = new AbortController().signal;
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
export const fields = {
  name: 'Build',
  link: 'https://git.example/%{project_path}',
  image: 'https://images.example/%{project_id}.svg',
};
export function row(
  id: number,
  kind: 'project' | 'group',
  name: string | null = fields.name,
) {
  return {
    id,
    kind,
    name,
    link_url: fields.link,
    image_url: fields.image,
    rendered_link_url: 'https://git.example/team/app',
    rendered_image_url: 'https://images.example/7.svg',
  };
}
export function fixture() {
  const state = {
    level: 50,
    edit: true,
    read: true,
    archived: false,
    pending: false,
    actor: 'gid://gitlab/User/42',
    project: [row(11, 'project')],
    group: [row(21, 'group', null)],
    before: () => {},
    after: () => {},
    writeStatus: 200,
    readStatus: 200,
    resultId: 11,
  };
  const reads: URL[] = [];
  const writes: {
    path: string;
    body: unknown;
    method?: string;
    redirect?: string;
  }[] = [];
  const subject = (group: boolean) => ({
    id: group ? 'gid://gitlab/Group/3' : 'gid://gitlab/Project/7',
    fullPath: group ? 'team' : 'team/app',
    archived: state.archived,
    markedForDeletion: state.pending,
    maxAccessLevel: { integerValue: state.level },
    userPermissions: {
      read: state.read,
      edit: state.edit,
      adminAllResources: false,
    },
  });
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const parsed = new URL(url, 'https://git.example');
    const path = parsed.pathname.split('/api/v4')[1];
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (parsed.pathname.endsWith('/api/graphql')) {
      const isGroup = body.variables.path === 'team';
      return Response.json({
        data: {
          currentUser: { id: state.actor },
          subject: {
            ...subject(isGroup),
            ...(!isGroup && { owner: subject(true) }),
          },
        },
      });
    }
    if ((init.method ?? 'GET') === 'GET') {
      reads.push(parsed);
      if (path.endsWith('/render'))
        return Response.json(row(11, 'project'), { status: state.readStatus });
      state.before();
      const rows = path.startsWith('/groups/')
        ? [...state.group]
        : [...state.project, ...state.group];
      const page = Number(parsed.searchParams.get('page'));
      const summary = parsed.searchParams.get('per_page') === '4';
      return Response.json(summary ? rows : rows.slice(page - 1, page), {
        status: state.readStatus,
        headers: {
          'X-Page': String(page),
          'X-Total-Pages': String(rows.length),
        },
      });
    }
    writes.push({ path, method: init.method, body, redirect: init.redirect });
    state.after();
    return state.writeStatus === 204
      ? new Response(null, { status: 204 })
      : Response.json({ id: state.resultId }, { status: state.writeStatus });
  });
  vi.stubGlobal('fetch', fetch);
  return { state, reads, writes, fetch };
}
