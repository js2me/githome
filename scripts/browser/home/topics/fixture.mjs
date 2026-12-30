import { host, respond as resource } from '../navigation/fixture.mjs';
export { host } from '../navigation/fixture.mjs';
const project = {
  id: 77,
  name: 'Portal',
  path: 'portal',
  path_with_namespace: 'platform/portal',
  default_branch: 'main',
  visibility: 'private',
  description: 'Internal portal',
  topics: [
    'product',
    'frontend',
    'data',
    'équipe',
    'ux',
    'release',
    'Code'.repeat(36),
  ],
  web_url: 'https://' + host + '/platform/portal',
};
export const state = {
  writes: [],
  searches: [],
  topics: [],
  missing: false,
  ignore: false,
  project,
};
const sample = [
  'product',
  'frontend',
  'devops',
  'python',
  'javascript',
  'typescript',
  'ci',
].map((name, i) => ({
  id: i + 1,
  name,
  title: name === 'python' ? 'Python' : name,
  total_projects_count: 80 - i,
  avatar_url: 'https://untrusted.example.test/image.svg',
}));
export function respond(request) {
  const url = new URL(request.url());
  const path = url.pathname.split('/api/v4')[1] ?? '';
  const method = request.method();
  const body = request.postData() ? JSON.parse(request.postData()) : undefined;
  const reply = (data, status = 200, headers = {}) =>
    request.respond({
      status,
      headers,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  if (path === '/topics') {
    const page = Number(url.searchParams.get('page'));
    const query = url.searchParams.get('search') ?? '';
    state.topics.push({ page, query });
    if (state.missing) return reply({}, 404);
    const all = sample.filter((item) => item.name.includes(query));
    return reply(all.slice((page - 1) * 4, page * 4), 200, {
      'X-Next-Page': page * 4 < all.length ? String(page + 1) : '',
    });
  }
  if (path === '/projects/77') {
    if (method === 'PUT') {
      state.writes.push([method, path, body]);
      if (!state.ignore) Object.assign(project, body);
    }
    return reply(project);
  }
  if (path === '/projects' && method === 'POST') {
    state.writes.push([method, path, body]);
    return reply(
      { ...project, id: 99, ...body, path_with_namespace: 'me/' + body.path },
      201,
    );
  }
  if (path === '/projects/99')
    return reply({
      ...project,
      id: 99,
      name: 'Docs',
      path: 'docs',
      path_with_namespace: 'me/docs',
      topics: ['frontend'],
    });
  if (path === '/projects' && url.searchParams.get('per_page') !== '1') {
    const params = Object.fromEntries(url.searchParams);
    state.searches.push(params);
    const second = {
      ...project,
      id: 80,
      path_with_namespace: 'other/web',
      name: 'Web',
      topics: ['frontend', 'python'],
    };
    const names = (params.topic || '').split(',').filter(Boolean);
    return reply(
      [project, second].filter(
        (item) =>
          names.every((name) => item.topics.includes(name)) &&
          item.name.toLowerCase().includes(params.search?.toLowerCase() ?? ''),
      ),
    );
  }
  return resource(request);
}
