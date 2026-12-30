import { createFixture, discussionPath, host, iid, projectId } from '../../discussion/fixture.mjs';

export const threadId = '72'.repeat(20);
export const title = 'Cover session cleanup on sign out';
export const projectPath = 'team/session';
export const body = 'Please cover both new lines with a test.';
export const href = 'https://' + host + '/' + projectPath + '/-/merge_requests/' + iid + '#note_91';
const issues = '/api/v4/projects/' + projectId + '/issues';

export function createIssueFixture() {
  const fixture = createFixture();
  const requests = [];
  const access = [];
  let thread;
  const issue = {
    id: 337,
    iid: 34,
    project_id: projectId,
    title,
    state: 'opened',
    author: { id: 21, username: 'reviewer', name: 'Example Reviewer' },
    assignees: [],
    labels: [],
    confidential: true,
    created_at: '2026-12-13',
    updated_at: '2026-12-13',
    issue_type: 'issue',
    time_stats: { time_estimate: 0, total_time_spent: 0 },
    web_url: 'https://' + host + '/' + projectPath + '/-/issues/34',
    user_notes_count: 0,
  };
  const state = {
    requests,
    access,
    writes: fixture.writes,
    reads: 0,
    lists: 0,
    allowed: true,
    stale: false,
    private: false,
    result: 'resolved',
    resolved: false,
    pending: null,
    async handle(request) {
      const path = new URL(request.url()).pathname.replace('/git-proxy/' + host, '');
      const json = (data, status = 200) =>
        request.respond({ status, contentType: 'application/json', body: JSON.stringify(data) });
      if (path === discussionPath + '/' + threadId && request.method() === 'GET') {
        state.reads++;
        const copy = structuredClone(thread);
        if (state.stale) copy.id = 'different';
        if (state.private) copy.notes[0].internal = true;
        copy.resolved = copy.notes[0].resolved = state.resolved;
        return json(copy);
      }
      if (path === '/api/graphql' && request.postData().includes('DiscussionIssueAccess')) {
        access.push(JSON.parse(request.postData()).variables);
        const project = { id: 'gid://gitlab/Project/' + projectId, userPermissions: { createIssue: true } };
        const note = {
          id: 'gid://gitlab/DiffNote/91',
          noteableType: 'MergeRequest',
          internal: false,
          project,
          userPermissions: { resolveNote: state.allowed },
        };
        return json({ data: { project, note } });
      }
      if (path === issues && request.method() === 'POST') {
        requests.push(JSON.parse(request.postData()));
        if (state.pending) await state.pending.promise;
        if (state.result === 'uncertain') return json({}, 502);
        state.resolved = state.result === 'resolved';
        return json(issue, 201);
      }
      if (path === issues + '/34') return json(issue);
      return fixture.handle({
        ...request,
        respond(response) {
          if (path !== discussionPath) return request.respond(response);
          state.lists++;
          const data = JSON.parse(response.body);
          data.find((item) => item.id === '92').notes[1].internal = true;
          thread = data.find((item) => item.id === '91');
          Object.assign(thread, { id: threadId, resolved: state.resolved, resolvable: true });
          Object.assign(thread.notes[0], {
            internal: false,
            confidential: false,
            system: false,
            project_id: projectId,
            noteable_id: 101,
            noteable_iid: iid,
            noteable_type: 'MergeRequest',
            resolved: state.resolved,
          });
          return json(data);
        },
      });
    },
  };
  return state;
}
