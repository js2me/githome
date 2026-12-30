import { restoreEndings } from '@/shared/lib/diff/restore-endings';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabGraphql } from '../../../client';

export interface ConflictFile {
  ourPath: string;
  theirPath: string;
  content: string;
}
interface Page {
  project: {
    mergeRequest: {
      diffHeadSha: string | null;
      conflictFiles: {
        nodes: Partial<ConflictFile>[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      } | null;
    } | null;
  } | null;
}
interface Target {
  connection: GitLabConnection;
  projectPath: string;
  iid: number;
  signal: AbortSignal;
}

export async function readConflicts({
  connection,
  projectPath,
  iid,
  signal,
}: Target) {
  let after: string | null = null;
  let sha: string | null = null;
  const files: ConflictFile[] = [];
  const seen = new Set<string>();
  for (;;) {
    const page: Page = await gitlabGraphql<Page>(
      connection,
      `query ConflictFiles($projectPath: ID!, $iid: String!, $after: String) {
      project(fullPath:$projectPath) {
        mergeRequest(iid:$iid) {
          diffHeadSha
          conflictFiles(first: 25, after: $after) {
            nodes { ourPath theirPath content }
            pageInfo { hasNextPage endCursor }
          }
        }
      }
    }`,
      { projectPath, iid: String(iid), after },
      signal,
    );
    const mr = page.project?.mergeRequest;
    if (!mr?.diffHeadSha || !mr.conflictFiles?.nodes.length)
      throw new LocalizedError('mrManage.conflictsUnavailable');
    if (sha && sha !== mr.diffHeadSha)
      throw new LocalizedError('mrManage.stale');
    sha = mr.diffHeadSha;
    for (const { ourPath, theirPath, content } of mr.conflictFiles.nodes) {
      if (
        !ourPath ||
        !theirPath ||
        typeof content !== 'string' ||
        seen.has(ourPath) ||
        files.length >= 1000
      )
        throw new LocalizedError('mrManage.conflictsUnavailable');
      seen.add(ourPath);
      files.push({ ourPath, theirPath, content });
    }
    const { pageInfo } = mr.conflictFiles;
    if (!pageInfo.hasNextPage) return { sha, files };
    if (!pageInfo.endCursor || after === pageInfo.endCursor)
      throw new LocalizedError('mrManage.conflictsUnavailable');
    after = pageInfo.endCursor;
  }
}

export const hasConflictMarkers = (text: string) =>
  /^(?:<{7,}|={7,}|>{7,}|\|{7,})(?:\s|$)/m.test(text);

export async function resolveConflicts(
  target: Target,
  original: Awaited<ReturnType<typeof readConflicts>>,
  contents: string[],
  commitMessage?: string,
) {
  if (
    contents.length !== original.files.length ||
    contents.some(hasConflictMarkers)
  )
    throw new LocalizedError('mrManage.markers');
  // GitLab does not accept an expected SHA on this mutation. Refuse stale resolutions.
  const current = await readConflicts(target);
  if (
    current.sha !== original.sha ||
    current.files.length !== original.files.length ||
    current.files.some((file, i) => {
      const previous = original.files[i];
      return (
        file.ourPath !== previous.ourPath ||
        file.theirPath !== previous.theirPath ||
        file.content !== previous.content
      );
    })
  )
    throw new LocalizedError('mrManage.stale');
  target.signal.throwIfAborted();
  const files = original.files.map((file, index) => ({
    ...file,
    content: restoreEndings(file.content, contents[index]),
  }));
  const result = await gitlabGraphql<{
    mergeRequestResolveConflicts: {
      mergeRequest: { id: string } | null;
      errors: string[];
    } | null;
  }>(
    target.connection,
    `mutation ResolveConflicts($input:MergeRequestResolveConflictsInput!) {
   mergeRequestResolveConflicts(input:$input){errors mergeRequest {id}}
 }`,
    {
      input: {
        projectPath: target.projectPath,
        iid: String(target.iid),
        files,
        commitMessage: commitMessage || undefined,
      },
    },
  );
  const payload = result.mergeRequestResolveConflicts;
  if (payload?.errors.length) throw new Error(payload.errors.join('\n'));
  if (!payload?.mergeRequest)
    throw new LocalizedError('common.couldNotCompleteTheAction');
}
