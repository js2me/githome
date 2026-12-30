import { currentHead, host, mrApiPath } from '../../discussion/fixture.mjs';
import { imageFixture, newFile, oldFile } from '../images/fixture.mjs';

const refs = { base_sha: 'current-base', start_sha: 'current-start', head_sha: currentHead };
export const position = (x = 112, y = 64) => ({
  position_type: 'image',
  ...refs,
  old_path: oldFile,
  new_path: newFile,
  width: 448,
  height: 256,
  x,
  y,
});
const thread = (id, pos, body, resolved = false) => ({
  id: 'image-' + id,
  individual_note: false,
  notes: [
    {
      id,
      body,
      position: pos,
      type: 'DiffNote',
      resolvable: true,
      resolved,
      author: { id: 43, name: 'Maria Smith', username: 'maria' },
      created_at: '2026-12-01T01:00:00Z',
    },
  ],
});
const oldRefs = { head_sha: 'older-head', base_sha: 'older-base', start_sha: 'older-start' };
const published = mrApiPath + '/discussions';
const drafts = mrApiPath + '/draft_notes';
export function imageThreadFixture() {
  const fallback = imageFixture();
  const notes = [];
  const threads = [
    thread(1, position(), 'Please use our blue accent here.'),
    thread(2, position(310, 152), 'This is fixed.', true),
    thread(3, { ...position(), ...oldRefs, width: 384, height: 228 }, 'Previous revision only'),
    thread(4, { ...position(), width: 384, height: 228 }, 'Different dimensions'),
    thread(5, { ...position(), x: -2 }, 'Invalid coordinates'),
    thread(6, { ...position(), new_path: 'other.svg' }, 'Another path'),
  ];
  const state = {
    errors: fallback.errors,
    stale: false,
    writes: [],
    checks: 0,
    async handle(request) {
      const url = new URL(request.url());
      const path = url.pathname.replace('/git-proxy/' + host, '');
      const method = request.method();
      const send = (payload, status = 200) =>
        request.respond({ status, contentType: 'application/json', body: JSON.stringify(payload) });
      if (path === mrApiPath && method === 'GET') {
        state.checks++;
        return fallback.handle({
          ...request,
          respond: ({ body }) => {
            const mr = JSON.parse(body);
            if (state.stale) mr.diff_refs = { ...refs, base_sha: 'other-merge-base' };
            return send(mr);
          },
        });
      }
      if (path === mrApiPath + '/versions/40' && method === 'GET')
        return send({
          id: 40,
          base_commit_sha: oldRefs.base_sha,
          head_commit_sha: oldRefs.head_sha,
          start_commit_sha: oldRefs.start_sha,
          diffs: [{ old_path: oldFile, new_path: newFile, diff: '', renamed_file: true }],
        });
      if (path === published && method === 'GET') return send(threads);
      if (path === drafts && method === 'GET') return send(notes);
      if (method === 'POST' && [published, drafts].includes(path)) {
        const body = JSON.parse(request.postData());
        const id = 51 + state.writes.length;
        state.writes.push({ path, body });
        if (path === published) {
          const created = thread(id, body.position, body.body);
          threads.push(created);
          return send(created, 201);
        }
        const draft = { id, author_id: 21, merge_request_id: 101, ...body };
        notes.push(draft);
        return send(draft, 201);
      }
      return fallback.handle(request);
    },
  };
  return state;
}
