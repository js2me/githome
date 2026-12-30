import { createFixture, discussionPath, filePath, host, mrApiPath, projectId } from '../fixture.mjs';

const date = '2026-12-20T10:00:00Z';
const author = { id: 22, name: 'Example Reviewer', username: 'reviewer' };
const refs = { base_sha: 'a'.repeat(40), start_sha: 'b'.repeat(40), head_sha: 'c'.repeat(40) };
export const head = refs.head_sha;
const draftsPath = mrApiPath + '/draft_notes';
const branchName = 'feature/session-' + 'f'.repeat(40);
const branchPath = '/api/v4/projects/' + projectId + '/repository/branches/' + encodeURIComponent(branchName);
const suggestionsPath = '/api/v4/suggestions';
export const code = [
  'export function restoreSession() {',
  '  const session = getSession();',
  '  if (!session) return;',
  '  const fence = "```";',
  '  logSession(session);',
  '  const user = session.user;',
  '  const name = user.name;',
  '  showProfile(name);',
  '  saveSession(session);',
  '  return session;',
  '}',
];
const diff = {
  old_path: filePath, new_path: filePath, a_mode: '100644', b_mode: '100644',
  diff: [
    '@@ -1,3 +1,11 @@',
    ' ' + code[0], '-  skipLegacySessionChecks();',
    ...code.slice(1, -1).map(line => '+' + line), ' }',
    '@@ -20 +28 @@', '-const delay = 1;', '+const delay = 10;',
  ].join('\n'),
};

const thread = (id, start, end, content, state = {}) => {
  const suggestion = {
    id, from_line: start, to_line: end, appliable: true, applied: false,
    from_content: code.slice(start - 1, end).join('\n') + '\n',
    to_content: content + '\n', ...state,
  };
  return {
    id: String(900 + id), individual_note: false,
    notes: [{
      id: 100 + id, author, type: 'DiffNote', created_at: date, updated_at: date,
      body: ['```suggestion:-' + (end - start) + '+0', content, '```'].join('\n'),
      resolvable: true, resolved: suggestion.applied,
      position: { ...refs, old_path: filePath, new_path: filePath, new_line: end, position_type: 'text' },
      suggestions: [suggestion],
    }],
  };
};

const send = (request, data, status = 200) => request.respond({
  status, contentType: 'application/json', body: JSON.stringify(data),
});

export function createSuggestionsFixture() {
  const base = createFixture();
  const threads = [
    thread(1, 5, 5, '  logSessionId(session.id);'),
    thread(2, 6, 7, '  const name = session.user?.name ?? "Guest";'),
    thread(3, 7, 7, '  const name = user.displayName;'),
    thread(4, 8, 8, '  showProfile(name, session); // ' + 'longIdentifier'.repeat(22)),
    thread(5, 9, 9, '  persistSession(session);', { appliable: false, applied: true }),
    thread(6, 10, 10, '  return session.id;', { appliable: false }),
  ];
  const drafts = [];
  const comments = [];
  const puts = [];
  const errors = [];
  const server = {
    branchHead: head,
    canPush: true,
    rejectNext: false,
    loseResponse: false,
    delay: null,
    drafts, comments, puts, errors,
    suggestion: id => threads.find(t => t.notes[0].suggestions[0].id === id).notes[0].suggestions[0],
    async handle(request) {
      const path = new URL(request.url()).pathname.replace('/git-proxy/' + host, '');
      const method = request.method();
      const body = JSON.parse(request.postData() || '{}');
      if (method === 'GET') {
        if (path === '/api/v4/version') return send(request, { version: '19.7.0-ee' });
        if (path === draftsPath) return send(request, drafts);
        if (path === discussionPath) return send(request, threads);
        if (path.startsWith(discussionPath + '/')) {
          const item = threads.find(thread => path === discussionPath + '/' + thread.id);
          return item ? send(request, item) : send(request, {}, 404);
        }
        if (path === branchPath) {
          return send(request, { name: branchName, commit: { id: server.branchHead }, can_push: server.canPush });
        }
        if (path === mrApiPath + '/diffs') return send(request, [diff]);
        if (path.endsWith('/diffs_batch.json') && !request.url().includes('diff_id=40')) return send(request, { diff_files: [diff] });
        if (path === mrApiPath || path === mrApiPath + '/versions' || path === mrApiPath + '/versions/41') {
          return base.handle({
            ...request,
            respond(response) {
              const result = JSON.parse(response.body);
              if (path === mrApiPath) return send(request, {
                ...result, source_project_id: projectId, target_project_id: projectId,
                source_branch: branchName, sha: head, diff_refs: refs,
              });
              const version = Array.isArray(result) ? result[0] : result;
              Object.assign(version, {
                base_commit_sha: refs.base_sha, start_commit_sha: refs.start_sha, head_commit_sha: head,
              });
              if (version.diffs) version.diffs = [diff];
              return send(request, result);
            },
          });
        }
        return base.handle(request);
      }
      if (method === 'POST' && path === draftsPath) {
        const draft = { ...body, id: drafts.length + 1, author_id: 21, merge_request_id: 101 };
        drafts.push(draft);
        return send(request, draft, 201);
      }
      if (method === 'POST' && path === discussionPath) {
        comments.push(body);
        return send(request, {
          id: 'posted', individual_note: false,
          notes: [{ ...body, author, id: 120, type: 'DiffNote', created_at: date, updated_at: date }],
        }, 201);
      }
      if (method === 'PUT' && path.startsWith(suggestionsPath + '/')) {
        puts.push({ path, body });
        if (server.delay) await server.delay.promise;
        if (server.rejectNext) {
          server.rejectNext = false;
          return send(request, { message: 'Failed to apply suggestion' }, 422);
        }
        const single = path.match(/^\/api\/v4\/suggestions\/(\d+)\/apply$/);
        const ids = single ? [Number(single[1])] : path === suggestionsPath + '/batch_apply' && Array.isArray(body.ids) ? body.ids : [];
        const selected = threads.filter(t => ids.includes(t.notes[0].suggestions[0].id));
        if (!ids.length || selected.length !== ids.length) return send(request, {}, 400);
        const result = selected.map(({ notes: [note] }) => {
          note.resolved = true;
          return Object.assign(note.suggestions[0], { applied: true, appliable: false });
        });
        if (server.loseResponse) return send(request, {}, 503);
        return send(request, single ? result[0] : result);
      }
      // Opening the MR also updates the client's review read marker.
      if (path === '/api/graphql' || path === '/api/v4/markdown' ||
          path === mrApiPath + '/notes' || path === mrApiPath + '/notes/1000') {
        return base.handle(request);
      }
      errors.push(method + ' ' + path);
      return send(request, {}, 404);
    },
  };
  return server;
}
