import { currentHead, host, mrApiPath, projectId } from '../../discussion/fixture.mjs';
import { createSafetyFixture, revision } from '../safety/fixture.mjs';

export const oldFile = 'assets/login card.svg';
export const newFile = 'assets/sign-in.svg';
const repository = '/api/v4/projects/' + projectId + '/repository';
const changed = (name, flags = {}) => ({ old_path: name, new_path: name, diff: '', ...flags });
const pair = changed(newFile, { old_path: oldFile, renamed_file: true, too_large: true });
const diffs = [
  pair,
  changed('removed.svg', { deleted_file: true }),
  changed('new.svg', { new_file: true, collapsed: true }),
  changed('invalid.png', { new_file: true }),
  changed('pointer.png', { new_file: true }),
  changed('large.svg', { new_file: true }),
  changed('retry.svg', { new_file: true }),
];
const svg = (
  after,
) => `<svg xmlns="http://www.w3.org/2000/svg" width="${after ? 448 : 384}" height="${after ? 256 : 228}" onload="window.shouldNotExecute=true">
<script>window.shouldNotExecute=true</script>
<image href="https://blocked.invalid/pixel.png" width="1" height="1"/>
<rect x="10" y="10" width="364" height="208" rx="${after ? 20 : 6}" fill="#fff" stroke="#c2cfd9" stroke-width="2"/>
<rect x="38" y="40" width="96" height="16" rx="4" fill="#142d3f"/>
<rect x="38" y="76" width="${after ? 242 : 298}" height="8" rx="4" fill="#d3dce7"/>
<rect x="38" y="92" width="196" height="8" rx="4" fill="#d3dce7"/>
<rect x="38" y="138" width="${after ? 154 : 120}" height="42" rx="8" fill="${after ? '#15765d' : '#286ccb'}"/>
<circle cx="68" cy="159" r="7" fill="white"/>
<rect x="90" y="155" width="42" height="8" rx="4" fill="white"/>
${after ? '<circle cx="310" cy="152" r="16" fill="#c6e2f8"/>' : ''}
</svg>`;
export function imageFixture() {
  const fallback = createSafetyFixture();
  const state = {
    errors: fallback.errors,
    reads: [],
    async handle(request) {
      const url = new URL(request.url());
      const path = url.pathname.replace('/git-proxy/' + host, '');
      const json = (value) =>
        request.respond({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(value),
        });
      if (path === mrApiPath + '/discussions') return json([]);
      if (path === mrApiPath + '/diffs') return json(diffs);
      if (path.endsWith('/diffs_batch.json')) return json({ diff_files: diffs });
      if (path === mrApiPath + '/versions/41')
        return json({ base_commit_sha: 'current-base', head_commit_sha: currentHead, diffs });
      if (path === repository + '/compare')
        return json({ commit: { id: currentHead }, commits: [], diffs: [pair] });
      if (path === repository + '/merge_base') return json({ id: revision });
      if (path.startsWith(repository + '/files/') && /\.(svg|png)\/raw$/.test(path)) {
        const name = decodeURIComponent(path.split('/').at(-2));
        const ref = url.searchParams.get('ref');
        if (
          url.searchParams.get('lfs') !== 'true' ||
          request.headers()['private-token'] !== 'test-private-header' ||
          url.href.includes('test-private-header')
        )
          state.errors.push('unsafe or unpinned image request');
        state.reads.push({ name, ref });
        let body = svg(ref === currentHead);
        if (name === 'invalid.png') body = '<script>window.shouldNotExecute=true</script>';
        if (name === 'pointer.png')
          body =
            'version https://git-lfs.github.com/spec/v1\noid sha256:' +
            'a'.repeat(64) +
            '\nsize 7234\n';
        if (name === 'large.svg')
          body = '<svg xmlns="http://www.w3.org/2000/svg" width="20000" height="1"/>';
        return request.respond({ status: 200, contentType: 'application/octet-stream', body });
      }
      return fallback.handle(request);
    },
  };
  return state;
}
