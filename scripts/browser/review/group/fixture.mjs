import { createFixture as projectFixture, host } from '../bulk/fixture.mjs';

const root = 'https://' + host;
const team = {
  id: 13,
  path: 'apps',
  full_path: 'team/apps',
  name: 'Applications',
  web_url: root + '/groups/team/apps',
  visibility: 'private',
};
const project = (id, path, name) => ({
  id,
  path: path.split('/').at(-1),
  name,
  web_url: root + '/team/apps/' + path,
  path_with_namespace: 'team/apps/' + path,
  default_branch: 'main',
});
const apps = [
  project(77, 'session', 'Session'),
  project(78, 'web/payments', 'Payments'),
  project(79, 'mobile/native/downloads', 'Downloads'),
];
export function createFixture() {
  const data = projectFixture();
  const item = (i, iid, project, title, state = 'opened') => ({
    ...data.requests[i],
    id: 1000 + i,
    iid,
    project_id: project.id,
    source_project_id: project.id,
    references: i === 1 ? undefined : { full: project.path_with_namespace + '!' + iid },
    title,
    state,
    upvotes: i + 1,
    user_notes_count: i,
    source_branch: 'feature/' + project.path,
    web_url: project.web_url + '/-/merge_requests/' + iid,
  });
  const requests = [
    item(0, 7, apps[0], 'Restore searches after signing in'),
    item(1, 7, apps[1], 'Retry interrupted payments'),
    item(2, 31, apps[2], 'Limit downloads on mobile networks'),
    item(3, 9, apps[1], 'Use the new invoice format', 'merged'),
    item(4, 12, apps[0], 'Preserve past sessions', 'closed'),
  ];
  const fixture = { host, reads: [], writes: data.writes, denied: false };
  fixture.handle = async (request) => {
    const url = new URL(request.url());
    const path = decodeURIComponent(url.pathname.split('/api/v4')[1] || '');
    const params = url.searchParams;
    const reply = (value, status = 200, headers = {}) =>
      request.respond({ status, contentType: 'application/json', headers, body: JSON.stringify(value) });
    if (request.method() === 'GET') {
      fixture.reads.push({ path, params });
      if (path === '/groups/team/apps' || path === '/groups/13') return reply(team);
      if (path === '/groups/13/projects')
        return reply(params.get('include_subgroups') === 'true' ? apps : apps.slice(0, 1));
      if (path === '/groups/13/subgroups')
        return reply([{ ...team, id: 14, name: 'Web', full_path: 'team/apps/web', path: 'web' }]);
      if (path === '/groups/13/labels') return reply(data.labels);
      if (path === '/groups/13/milestones') return reply([{ id: 1, title: 'Release 2.1' }]);
      if (path === '/groups/13/members/all')
        return reply([{ id: 9, name: 'Jules Brown', username: 'jules' }]);
      if (path === '/groups/13/merge_requests') {
        if (fixture.denied) return reply({ message: 'Access denied' }, 403);
        const state = params.get('state');
        const source = Number(params.get('source_project_id'));
        const matches = requests.filter(
          (m) =>
            (!state || state === 'all' || m.state === state) && (!source || m.source_project_id === source),
        );
        const page = Number(params.get('page'));
        const next = page === 1 && matches.length > 2;
        return reply(matches.slice((page - 1) * 2, page * 2), 200, {
          'X-Total': String(matches.length),
          'X-Next-Page': next ? '2' : '',
        });
      }
      const target = path.match(/^\/projects\/(\d+)(?:\/merge_requests\/(\d+))?$/);
      if (target)
        return reply(
          target[2]
            ? requests.find((row) => row.project_id === Number(target[1]) && row.iid === Number(target[2]))
            : apps.find((project) => project.id === Number(target[1])),
        );
    }
    return data.handle(request);
  };
  return fixture;
}
