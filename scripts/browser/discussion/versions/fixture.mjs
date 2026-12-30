import { createFixture, currentHead, host, mrApiPath, projectId } from '../fixture.mjs';

export const secondHost = 'other.gitlab.test';
export const heads = { current: 'a'.repeat(40), older: 'b'.repeat(40) };
const patch = (path, diff) => ({
  old_path: path,
  new_path: path,
  new_file: false,
  deleted_file: false,
  renamed_file: false,
  diff,
});
const diffs = [
  patch(
    'src/refresh.ts',
    '@@ -1,2 +1,2 @@\n-const count = 1;\n-oldRefresh();\n+const count=1;\n+refreshSession();',
  ),
  patch('src/spacing.ts', '@@ -1 +1 @@\n-  reset();\n+reset();'),
];
export function createVersionsFixture() {
  const primary = createFixture();
  const secondary = createFixture();
  const comparisons = [];
  return {
    primary,
    comparisons,
    async handle(request) {
      const url = new URL(request.url());
      const currentHost = url.pathname.split('/')[2];
      const path = url.pathname.slice(('/git-proxy/' + currentHost).length);
      const send = (data) =>
        request.respond({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(data),
        });
      if (path.endsWith('/repository/compare')) {
        const query = Object.fromEntries(url.searchParams);
        comparisons.push({ path, query });
        return send({
          commit: { id: query.to },
          commits: [],
          diffs,
          compare_timeout: query.to === heads.older,
        });
      }
      if (currentHost === host && path === mrApiPath + '/draft_notes' && request.method() === 'GET') {
        return send([{ id: 6, author_id: 21, merge_request_id: 101, note: 'Ready to publish' }]);
      }
      const inner = currentHost === host ? primary : secondary;
      const proxyUrl = new URL(url);
      proxyUrl.pathname = proxyUrl.pathname
        .replace(currentHost, host)
        .replace(/team%2Fsession/i, String(projectId));
      const proxyRef = Object.entries(heads).find(([, sha]) => sha === url.searchParams.get('ref'));
      if (proxyRef) proxyUrl.searchParams.set('ref', proxyRef[0] === 'current' ? currentHead : 'older-head');
      return inner.handle({
        ...request,
        url: () => proxyUrl.href,
        respond(result) {
          if (result.contentType !== 'application/json') return request.respond(result);
          let body = result.body
            .replaceAll(currentHead, heads.current)
            .replaceAll('older-head', heads.older)
            .replaceAll(host, currentHost);
          if (path === mrApiPath) {
            const mr = JSON.parse(body);
            mr.author = { id: 22, name: 'Example Developer', username: 'developer' };
            mr.source_project_id = 88;
            mr.sha = heads.current;
            if (currentHost === secondHost) mr.title = 'Other account review';
            body = JSON.stringify(mr);
          }
          return request.respond({ ...result, body });
        },
      });
    },
  };
}
