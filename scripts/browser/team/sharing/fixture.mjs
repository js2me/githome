import { mockProxy } from '../../mock-proxy.mjs';

export async function useTeamFixture(page) {
  const admin = { id: 1, name: 'Team Admin', username: 'admin', access_level: 50 };
  const candidate = { id: 9, name: 'Operations', full_path: 'platform/operations' };
  const link = {
    group_id: 11, group_name: 'Design',
    group_full_path: 'platform/design-system',
    group_access_level: 20, expires_at: '2033-06-10',
  };
  const group = {
    id: 8, name: 'Team', path: 'team', full_path: 'team', parent_id: null,
    shared_with_groups: [{...link}],
  };
  const project = {
    id: 77, name: 'Demo', path: 'demo', path_with_namespace: 'team/demo',
    web_url: 'https://git.example/team/demo', default_branch: 'main',
    shared_with_groups: [{...link}],
  };
  const source = {
    id: 88, name: 'Backend', path_with_namespace: 'platform/backend',
    permissions: {project_access:{access_level:40}},
  };
  const users = [admin,
    {id:2, name:'Alice K.', username:'alice', access_level:50},
    {id:3, name:'Leo', username:'leo', access_level:20},
  ];
  const invited = [{created_at:'2026-12-10T00:00:00Z', invite_email: 'pending@example.test', access_level: 10}];
  const members = [admin];
  const writes = [];
  const fixture = {
    project, group, candidate, users, writes,
    projectRole: 50, groupRole: 50, partial: true,
  };
  await page.evaluateOnNewDocument(() => {
    const account = {id:'fixture',provider:'gitlab',gitlabUrl:'https://git.example',gitToken:'test'};
    localStorage.setItem('githome.language','en');
    localStorage.setItem('githome:connections',JSON.stringify({items:[account],activeId:account.id}));
  });
  await mockProxy(page, '*/git-proxy/*', request => {
    const url = new URL(request.url());
    const path = url.pathname.split('/api/v4')[1] ?? '';
    const method = request.method();
    const body = request.postData() ? JSON.parse(request.postData()) : undefined;
    const send = (data, status=200) => request.respond({
      status, contentType:'application/json', body: data === null ? '' : JSON.stringify(data),
    });
    if (path && method !== 'GET') writes.push({method, path, body});
    if (path === '/user') return send(admin);
    if (path === '/projects/77') return send({...project, permissions:{group_access:{access_level:fixture.projectRole}}});
    if (path === '/groups/8' || path === '/groups/team') return send(group);
    if (path === '/groups/9') return send(candidate);
    if (path === '/groups/11') return send({id:11,name:link.group_name,full_path:link.group_full_path});
    if (path === '/groups/8/members/all/1') return send({...admin, access_level:fixture.groupRole});
    if (path === '/groups/9/members/all/1') return send({...admin, access_level:10});
    if (path === '/projects/88') return send(source);
    if (path === '/projects/88/members') return send(users);
    if (path === '/projects/88/invitations') return send(invited);
    if (path.endsWith('/members') || path.endsWith('/members/all'))
      return send(path.startsWith('/groups/') ? [{...admin,access_level:fixture.groupRole}] : members);
    if (path === '/groups' || path === '/projects/77/share_locations')
      return send(url.searchParams.get('search')?.startsWith('op') ? [candidate] : []);
    if (path === '/projects')
      return send(url.searchParams.get('search')?.startsWith('back') ? [source] : []);
    const scope = path.startsWith('/groups') ? group : project;
    if (method === 'POST' && path.endsWith('/share')) {
      scope.shared_with_groups.push({
        group_id: body.group_id, group_name:candidate.name, group_full_path:candidate.full_path,
        group_access_level:body.group_access, expires_at:body.expires_at ?? null,
      });
      return send(scope === group ? group : {id: 21, project_id:77, ...body}, 201);
    }
    if (method === 'DELETE' && path.includes('/share/')) {
      scope.shared_with_groups = scope.shared_with_groups.filter(item => !path.endsWith('/'+item.group_id));
      return send(null,204);
    }
    if (path === '/projects/77/import_project_members/88') {
      if (fixture.partial) {
        members.push({...users[1],access_level:40});
        return send({status:'error',message:{leo:'Member limit reached'},total_members_count:3});
      }
      members.push(users[2]);
      return send({status:'success'});
    }
    return send([]);
  });
  return fixture;
}
