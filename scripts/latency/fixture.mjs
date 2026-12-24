import {
  createFixture,
  discussionPath,
  filePath,
  host,
  iid,
  mrApiPath,
  projectId,
} from '../browser/discussion/fixture.mjs';
import { mockProxy } from '../browser/mock-proxy.mjs';

export const route = `/repository/${projectId}/merge-requests/${iid}`;
export const card = `[id="diff-file-${encodeURIComponent(`${filePath}\0${filePath}`)}"]`;
export const connection = {
  id: 'review',
  provider: 'gitlab',
  gitToken: 'fixture',
  gitlabUrl: `https://${host}`,
};

export function reviewRequests(fileCount = 255) {
  const discussionsBySize = { 30: 15, 255: 50, 3000: 240 };
  if (!Object.hasOwn(discussionsBySize, fileCount))
    throw Error('Unknown review size');
  // The small demo is for find-in-diff. The other two exercise long jumps.
  const lineCount = fileCount === 30 ? 150 : 5000;
  const largeDiff = [
    `@@ -1,${lineCount} +1,${lineCount} @@`,
    ...Array.from(
      { length: lineCount },
      (_, i) => `-const line${i} = 'before';`,
    ),
    ...Array.from(
      { length: lineCount },
      (_, i) => `+const line${i} = 'after';`,
    ),
  ].join('\n');
  const files = Array.from({ length: fileCount }, (_, i) => {
    const path = i === 0 ? filePath : `src/generated/feature-${i}/index.ts`;
    return {
      old_path: path,
      new_path: path,
      diff: i === 0 ? largeDiff : '@@ -1 +1 @@\n-before\n+after',
    };
  });
  const discussions = Array.from(
    { length: discussionsBySize[fileCount] },
    (_, i) => ({
      id: `perf-${i}`,
      individual_note: i !== 0,
      notes: [
        {
          id: i + 1,
          ...(i === 0 && {
            type: 'DiffNote',
            can_update: true,
            resolvable: true,
            resolved: false,
            position: {
              position_type: 'text',
              new_path: filePath,
              old_path: filePath,
              old_line: 2,
              head_sha: 'a'.repeat(40),
              base_sha: 'current-base',
              start_sha: 'current-start',
            },
          }),
          body: 'Check the updated calculation.',
          author: { id: 21, name: 'Reviewer', username: 'reviewer' },
          created_at: '2026-11-30T10:00:00Z',
          updated_at: '2026-11-30T10:00:00Z',
        },
      ],
    }),
  );

  const fixture = createFixture();
  return (request) => {
    const { pathname, searchParams } = new URL(request.url());
    const respond = (response) =>
      request.respond({
        ...response,
        headers: {
          ...response.headers,
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
          'Access-Control-Allow-Headers': 'content-type, private-token',
        },
      });
    const json = (data) =>
      respond({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    if (request.method() === 'OPTIONS') return respond({ status: 204 });
    if (pathname.endsWith('/diffs_batch.json'))
      return json({ diff_files: files });
    if (pathname.endsWith(`${mrApiPath}/diffs`)) return json(files);
    if (pathname.endsWith(discussionPath)) {
      const start = (Number(searchParams.get('page') ?? 1) - 1) * 100;
      return json(discussions.slice(start, start + 100));
    }
    return fixture.handle({
      ...request,
      respond: (response) =>
        respond({
          ...response,
          body: response.body.replaceAll('current-head', 'a'.repeat(40)),
        }),
    });
  };
}

export async function configureReview(page) {
  // Web builds call GitLab directly, while Electron uses the proxy.
  await mockProxy(page, `*${host}/*`, reviewRequests());
  await page.evaluateOnNewDocument((connection) => {
    localStorage.setItem('githome.language', 'en');
    localStorage.setItem('githome:codex-enabled', 'true');
    localStorage.setItem(
      'githome:connections',
      JSON.stringify({
        items: [connection],
        activeId: connection.id,
      }),
    );
    window.githomeAi = {
      status: async () => ({ installed: true, loggedIn: true }),
      subscribe: () => () => {},
    };
  }, connection);
}
