import { createFixture, host, mrApiPath, projectId } from '../fixture.mjs';

export const head = 'c'.repeat(40);
const nextHead = 'f'.repeat(40);
const root = mrApiPath + '/draft_notes';
const send = (req, data, status = 200) =>
  req.respond({
    status,
    contentType: 'application/json',
    body: data == null ? '' : JSON.stringify(data),
  });

export function createOutcomeFixture() {
  const fixture = createFixture();
  const drafts = ['Please cover the logout path.', 'The session guard looks good.'].map(
    (note, index) => ({
      note,
      id: index + 1,
      author_id: 21,
      merge_request_id: 101,
    }),
  );
  const reviewer = { username: 'reviewer' };
  const server = {
    drafts,
    head,
    errors: [],
    writes: [],
    verified: 0,
    mayApprove: true,
    mode: 'approve',
    approving: Promise.withResolvers(),
    ready: Promise.withResolvers(),
    async handle(request) {
      const path = new URL(request.url()).pathname.replace('/git-proxy/' + host, '');
      const method = request.method();
      const body = JSON.parse(request.postData() || '{}');
      if (method === 'GET') {
        if (path === '/api/v4/version')
          return send(request, {
            version: ['assign', 'ensure', 'legacy'].includes(server.mode) ? '19.6.1-ee' : '19.7.0-ee',
          });
        if (path === mrApiPath + '/approvals')
          return send(request, {
            approved_by: [],
            user_can_approve: server.mayApprove,
            user_has_approved: false,
            approvals_left: 0,
          });
        if (path === root) return send(request, drafts);
        const draft = drafts.find((item) => path === root + '/' + item.id);
        if (draft) return send(request, draft);
        if (
          path === mrApiPath ||
          path === mrApiPath + '/versions' ||
          path === mrApiPath + '/versions/41'
        ) {
          const refs = {
            base_sha: 'a'.repeat(40),
            start_sha: 'b'.repeat(40),
            head_sha: server.head,
          };
          return fixture.handle({
            ...request,
            respond(res) {
              const data = JSON.parse(res.body);
              if (path === mrApiPath) {
                server.verified++;
                return send(request, {
                  ...data,
                  author: { id: 22, username: 'developer', name: 'Developer' },
                  source_project_id: projectId,
                  sha: server.head,
                  diff_refs: refs,
                });
              }
              Object.assign(Array.isArray(data) ? data[0] : data, {
                base_commit_sha: refs.base_sha,
                start_commit_sha: refs.start_sha,
                head_commit_sha: server.head,
              });
              return send(request, data);
            },
          });
        }
        return fixture.handle(request);
      }
      if (method === 'POST' && path === root + '/bulk_publish') {
        server.writes.push(['publish', body]);
        if (server.mode === 'offline') return send(request, {}, 503);
        if (server.mode === 'after') server.head = nextHead;
        if (server.mode === 'accessLost') server.mayApprove = false;
        const selected = body.ids ?? drafts.map((item) => item.id);
        for (const id of server.mode === 'partial' ? selected.slice(0, 1) : selected) {
          const index = drafts.findIndex((item) => item.id === id);
          if (index !== -1) drafts.splice(index, 1);
        }
        if (server.mode === 'concurrent') drafts[0].note = 'Updated in another client';
        return send(request, null, 204);
      }
      const item = drafts.findIndex((draft) => path === root + '/' + draft.id + '/publish');
      if (method === 'PUT' && item >= 0) {
        server.writes.push(['single', drafts.splice(item, 1)[0].id]);
        return send(request, null, 204);
      }
      if (method === 'POST' && path === mrApiPath + '/notes') {
        server.writes.push(['summary', body]);
        return send(request, { id: 21, ...body }, 201);
      }
      if (method === 'POST' && path === mrApiPath + '/approve') {
        server.writes.push(['approve', body]);
        if (server.mode === 'approve') {
          server.ready.resolve(true);
          await server.approving.promise;
        }
        return send(request, {}, server.mode === 'reject' ? 409 : 201);
      }
      if (path === '/api/graphql') {
        if (body.query.includes('query EnsureReviewer')) {
          if (!['assign', 'ensure'].includes(server.mode))
            server.errors.push('Unexpected reviewer lookup');
          const nodes = server.mode === 'assign' ? [] : [reviewer];
          if (server.mode === 'ensure') server.head = nextHead;
          return send(request, {
            data: { currentUser: reviewer, project: { mergeRequest: { reviewers: { nodes } } } },
          });
        }
        if (body.query.includes('mutation AddReviewer')) {
          server.writes.push(['assign', body.variables]);
          server.head = nextHead;
          return send(request, { data: { mergeRequestSetReviewers: { errors: [] } } });
        }
        if (body.query.includes('mutation RequestChanges')) {
          server.writes.push(['requestChanges', body.variables]);
          return send(request, { data: { mergeRequestRequestChanges: { errors: [] } } });
        }
        if (!body.query.includes('mutation ')) return fixture.handle(request);
      }
      if (path === '/api/v4/markdown') return fixture.handle(request);
      // This profile never opted into posting viewed-file notes.
      server.errors.push(method + ' ' + path);
      return send(request, {}, 404);
    },
  };
  return server;
}
