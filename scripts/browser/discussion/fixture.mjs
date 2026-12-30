export const host = 'discussion.gitlab.test';
export const projectId = 77;
export const iid = 7;
export const mrApiPath = `/api/v4/projects/${projectId}/merge_requests/${iid}`;
export const discussionPath = `${mrApiPath}/discussions`;
export const filePath = 'src/features/session/session-state.ts';
export const oldFilePath = 'src/model/session-state.ts';
export const lineChange = {
  author: { id: 22, name: 'Example Developer', username: 'developer' },
  date: new Date(Date.now() - (3 * 60 + 5) * 60_000).toISOString(),
  versionNumber: 2,
  versionId: 41,
};

const date = '2026-11-30T10:00:00Z';
const author = { id: 21, name: 'Example Reviewer', username: 'reviewer' };
export const systemActivity = {
  author: { id: 23, name: 'Review Automation Bot', username: 'review-bot' },
  description: 'changed the description',
  linkText: 'issue #2',
  href: `https://${host}/team/session/-/issues/2`,
};
const linkedEvent = `mentioned in [${systemActivity.linkText}](${systemActivity.href})`;
const mentionedCommit = '75434965'.repeat(5);
export const mentionedCommitHref = `https://${host}/team/session/-/commit/${mentionedCommit}`;
const commitMention = `mentioned in commit ${mentionedCommit}`;
export const currentHead = 'c'.repeat(40);
const refs = {
  current: { base_sha: 'current-base', start_sha: 'current-start', head_sha: currentHead },
  historical: { base_sha: 'older-base', start_sha: 'older-start', head_sha: 'older-head' },
  unavailable: { base_sha: 'missing-base', start_sha: 'missing-start', head_sha: 'missing-head' },
};

export const body = {
  current: 'Please cover both new lines with a test.',
  historical: 'Why was this check removed?',
  secondHistorical: 'Keep the audit log on this path.',
  file: 'This comment applies to the whole file.',
  unavailable: 'This discussion refers to an unavailable version.',
  general: 'Please update the release notes.',
  between: 'Keep the follow-up description edits separate.',
  reply: 'Added the missing cases.',
  reopeningReply: 'One more case still needs to be covered.',
};

export const systemTimeline = [
  [systemActivity.description, systemActivity.author],
  [systemActivity.description, author],
  [systemActivity.description, systemActivity.author],
  [linkedEvent, systemActivity.author],
  [systemActivity.description, author],
  [body.between, author],
  [systemActivity.description, systemActivity.author],
  [systemActivity.description, author],
].map(([text, noteAuthor], index) => ({
  text,
  author: noteAuthor,
  system: text !== body.between,
  date: `2026-11-30T10:0${index + 1}:00Z`,
  renderedBody: text === linkedEvent ? `mentioned in ${systemActivity.linkText}` : text,
}));

const project = {
  id: projectId, name: 'Session', path: 'session',
  name_with_namespace: 'team / Session', path_with_namespace: 'team/session',
  namespace: { id: 100, name: 'team', path: 'team', kind: 'group' },
  default_branch: 'main', web_url: `https://${host}/team/session`,
};
const mr = {
  id: 101, iid, project_id: projectId, title: 'Make sessions independent',
  description: 'Review session changes', author: lineChange.author, reviewers: [], assignees: [],
  state: 'opened', draft: false, detailed_merge_status: 'mergeable', labels: [],
  source_branch: 'feature', target_branch: 'main', created_at: date, updated_at: date,
  web_url: `${project.web_url}/-/merge_requests/${iid}`,
  references: { short: `!${iid}`, full: `team/session!${iid}` },
  diff_refs: refs.current, sha: currentHead, user_notes_count: 7,
};

const position = (version, values) => ({
  position_type: 'text', ...refs[version], new_path: filePath,
  old_path: version === 'historical' ? oldFilePath : filePath,
  ...values,
});
const thread = (id, text, anchor, extra) => ({
  id: String(id), individual_note: !anchor,
  notes: [{
    id, body: text, author, created_at: date, updated_at: date,
    ...(anchor && {
      position: anchor, type: 'DiffNote', resolvable: true, resolved: false,
      can_toggle_resolution: true, can_update: true,
    }),
    ...extra,
  }],
});
const patch = (oldPath, lines) => ({
  a_mode: '100644', b_mode: '100644', old_path: oldPath, new_path: filePath,
  renamed_file: oldPath !== filePath, diff: lines.join('\n'),
});
const currentChange = patch(filePath, [
  '@@ -178,6 +198,8 @@',
  ' // earlier current context',
  ' // setup',
  ' // current context',
  '+const useCurrentSession = true;',
  '+clearSessionOnSignOut(); // ' + 'longIdentifier'.repeat(30),
  ' return currentSession;',
  ' }',
  ' // after current session',
]);
const historicalChange = patch(oldFilePath, [
  '@@ -17,4 +25,4 @@',
  ' // historical context',
  '-skipLegacySessionChecks();',
  '+allowHistoricalSession();',
  ' auditHistoricalSession();',
  ' }',
]);
const versions = [
  [41, refs.current],
  [40, refs.historical],
].map(([id, ref]) => ({
  id, created_at: date, state: 'collected',
  base_commit_sha: ref.base_sha, start_commit_sha: ref.start_sha, head_commit_sha: ref.head_sha,
}));

const fixtureFile = (change, label, oldStart, newStart, insertAfter) => {
  const lines = change.diff.split('\n').slice(1);
  const prefix = [
    `// ${label} file start`,
    ...Array.from({ length: oldStart - 2 }, (_, index) => `// setup line ${index + 2}`),
  ];
  const extra = Array.from({ length: newStart - oldStart }, (_, index) => `// extra setup ${index + 1}`);
  const suffix = [
    ...Array.from({ length: 410 }, (_, index) => `// continued context ${index + 1}`),
    `// ${label} file end`,
    '',
  ];
  return {
    change: { ...change, diff: [
      `@@ -${insertAfter},0 +${insertAfter + 1},${extra.length} @@`,
      ...extra.map(line => `+${line}`),
      change.diff,
    ].join('\n') },
    before: [...prefix, ...lines.filter(line => !line.startsWith('+')).map(line => line.slice(1)), ...suffix].join('\n'),
    after: [...prefix.slice(0, insertAfter), ...extra, ...prefix.slice(insertAfter), ...lines.filter(line => !line.startsWith('-')).map(line => line.slice(1)), ...suffix].join('\n'),
  };
};
const currentContents = fixtureFile(currentChange, 'current', 178, 198, 100);
const historicalContents = fixtureFile(historicalChange, 'historical', 17, 25, 6);
const diffs = [currentContents.change];
const historicalDiffs = [historicalContents.change];
const rawFiles = new Map([
  [`${refs.current.base_sha}:${filePath}`, currentContents.before],
  [`${refs.current.head_sha}:${filePath}`, currentContents.after],
  [`${refs.historical.base_sha}:${oldFilePath}`, historicalContents.before],
  [`${refs.historical.head_sha}:${filePath}`, historicalContents.after],
]);

export const createFixture = ({ secondFile = false } = {}) => {
  const settingsPath = 'src/features/session/settings.ts';
  const currentDiffs = secondFile ? [...diffs, {
    ...currentChange,
    old_path: settingsPath,
    new_path: settingsPath,
    diff: '@@ -1 +1,2 @@\n export const settings = {};\n+export const expires = true;',
  }] : diffs;
  const current = thread(91, body.current, position('current', {
    new_line: 202,
    line_range: {
      start: { type: 'new', new_line: 201, line_code: 'file_180_201' },
      end: { type: 'new', new_line: 202, line_code: 'file_180_202' },
    },
  }));
  const discussions = [
    thread(92, body.historical, position('historical', { old_line: 18 })),
    thread(93, body.secondHistorical, position('historical', { old_line: 19, new_line: 27 }), {
      author: {
        ...author,
        avatar_url: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2260%22%3E%3Crect width=%2240%22 height=%2260%22 fill=%22teal%22/%3E%3C/svg%3E',
      },
      resolved: true,
    }),
    current,
    thread(98, body.file, position('current', { position_type: 'file' })),
    thread(94, body.unavailable, position('unavailable', { new_line: 99 })),
    thread(95, body.general),
    ...systemTimeline
      .map(({ text, system, author, date }, index) => thread(100 + index, text, undefined, {
        system, author, created_at: date, updated_at: date,
      })),
  ];
  discussions[0].notes.push({
    id: 99,
    system: true,
    author: lineChange.author,
    created_at: lineChange.date,
    body: `changed this line in [version ${lineChange.versionNumber} of the diff](/team/session/-/merge_requests/${iid}/diffs?diff_id=${lineChange.versionId}&start_sha=${refs.historical.head_sha}#${'a'.repeat(40)}_18_26)`,
  });
  const writes = [];
  const historyReads = [];
  let nextReplyId = 110;
  let rejectNextReply = false;
  let reviewNote;
  let latestReplyTime = 0;

  return {
    writes,
    historyReads,
    get reviewNote() { return reviewNote; },
    addRoutineUpdates() {
      const updates = [
        'added 1 commit\n\n* abc123 - Update dependencies',
        commitMention,
        '<p>changed title from <code class="idiff">Old</code> to <code class="idiff">New</code></p>',
      ];
      return updates.map((text, index) => {
        const id = nextReplyId++;
        const timestamp = new Date(Date.parse(systemTimeline.at(-1).date) + (index + 1) * 60_000).toISOString();
        discussions.push(thread(id, text, undefined, {
          system: true, author, created_at: timestamp, updated_at: timestamp,
        }));
        return id;
      });
    },
    resolveAllThreads() {
      for (const { notes } of discussions)
        for (const note of notes)
          if (note.resolvable) note.resolved = true;
    },
    addUnreadReply(discussionId) {
      latestReplyTime = Math.max(latestReplyTime, Date.now(), Date.parse(lineChange.date),
        Date.parse(systemTimeline.at(-1).date)) + 1;
      const now = new Date(latestReplyTime).toISOString();
      const reply = {
        id: nextReplyId++, body: 'New reply in an existing thread.',
        author: lineChange.author, created_at: now, updated_at: now,
      };
      discussions.find(({ id }) => id === discussionId).notes.push(reply);
      return reply;
    },
    rejectNextReply() {
      rejectNextReply = true;
    },
    async handle(request) {
      const { pathname, searchParams } = new URL(request.url());
      const path = pathname.replace(`/git-proxy/${host}`, '');
      const method = request.method();
      let result = [];

      if (path === '/api/v4/user') result = author;
      else if (path === `/api/v4/projects/${projectId}`) result = project;
      else if (path === mrApiPath) result = mr;
      else if (path === `${mrApiPath}/versions`) result = versions;
      else if (path === `${mrApiPath}/versions/40`) {
        historyReads.push(path);
        result = { ...versions[1], diffs: historicalDiffs };
      } else if (path === `${mrApiPath}/versions/41`) result = { ...versions[0], diffs: currentDiffs };
      else if (path.endsWith('/diffs_batch.json')) {
        const historical = searchParams.get('diff_id') === '40';
        if (historical) historyReads.push(path);
        result = { diff_files: historical ? historicalDiffs : currentDiffs };
      } else if (path.startsWith(`/api/v4/projects/${projectId}/repository/files/`) && path.endsWith('/raw')) {
        const file = decodeURIComponent(path.split('/').at(-2));
        const content = rawFiles.get(`${searchParams.get('ref')}:${file}`);
        return request.respond({ status: content === undefined ? 404 : 200, contentType: 'text/plain', body: content ?? '' });
      } else if (path === `${mrApiPath}/diffs`) result = currentDiffs;
      else if (path === `${mrApiPath}/approvals`) result = { approved_by: [], approvals_left: 0, user_can_approve: true };
      else if (path === '/api/graphql') result = { data: {} };
      else if (path === '/api/v4/markdown') {
        const { text } = JSON.parse(request.postData());
        const html = text === linkedEvent
          ? `mentioned in <a href="${systemActivity.href}">${systemActivity.linkText}</a>`
          : text === commitMention
            ? `mentioned in commit <a href="${mentionedCommitHref}">${mentionedCommit.slice(0, 8)}</a>`
          : text;
        result = { html: html.startsWith('<p>') ? html : `<p>${html}</p>` };
      }
      else if (path === discussionPath) result = reviewNote
        ? [...discussions, { id: 'eyes', individual_note: true, notes: [reviewNote] }]
        : discussions;
      else if ((path === `${mrApiPath}/notes` && method === 'POST') ||
               (path === `${mrApiPath}/notes/1000` && method === 'PUT')) {
        const { body } = JSON.parse(request.postData());
        const now = new Date().toISOString();
        result = reviewNote = {
          id: 1000, body, author, created_at: reviewNote?.created_at ?? now, updated_at: now,
        };
      }
      else if (path === `${mrApiPath}/draft_notes` && method === 'POST') {
        const payload = JSON.parse(request.postData());
        writes.push({ method, path, payload });
        result = { id: 1, author_id: author.id, merge_request_id: mr.id, note: payload.note, discussion_id: payload.in_reply_to_discussion_id };
      } else if (path === `${discussionPath}/95/notes` && method === 'POST') {
        const payload = JSON.parse(request.postData());
        writes.push({ method, path, payload });
        const general = discussions.find(({ id }) => id === '95');
        general.individual_note = false;
        general.notes[0].type = 'DiscussionNote';
        result = { id: nextReplyId++, body: payload.body, author, created_at: date, updated_at: date };
        general.notes.push(result);
      } else if (path === `${discussionPath}/91/notes` && method === 'POST') {
        const payload = JSON.parse(request.postData());
        writes.push({ method, path, payload });
        if (rejectNextReply) {
          rejectNextReply = false;
          await request.respond({
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'Fixture rejected this reply' }),
          });
          return;
        }
        result = { id: nextReplyId++, body: payload.body, author, created_at: date, updated_at: date };
        current.notes.push(result);
      } else if (path === `${discussionPath}/91` && method === 'PUT') {
        const payload = JSON.parse(request.postData());
        writes.push({ method, path, payload });
        current.notes[0].resolved = payload.resolved;
        result = current;
      }

      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(result) });
    },
  };
};
