import type { ForgeConnection } from '@/shared/api/forge/connection';
import {
  createAiRepositoryWorkspace,
  isAiCommitId,
} from '@/shared/lib/ai/review-context';
import type { RepositoryFilesSource } from '@/shared/lib/repository-files/contracts';
import {
  type AiThreadTarget,
  snapshotAiThread,
} from '@/shared/ui/git-diff/ai/model/context';

export interface SourceAiFile {
  source: RepositoryFilesSource;
  connection: ForgeConnection;
  repository: string;
  path: string;
  ref: string;
  branch: string | null;
  content: string;
}

export function fileLineSnapshot(
  file: SourceAiFile,
  line: number,
  text: string,
  revision: string,
  fileUrl: string,
): AiThreadTarget | undefined {
  const workspace = createAiRepositoryWorkspace(
    file.connection,
    file.repository,
    revision,
  );
  if (!workspace) return;
  const context = {
    workspace: {
      ...workspace,
      ...(file.branch && { fetchRef: `refs/heads/${file.branch}` }),
    },
    reviewUrl: fileUrl,
    title: file.path,
  };
  const key = String(line);
  return {
    context,
    scope: 'source',
    snapshot: snapshotAiThread(
      context,
      { old_path: file.path, new_path: file.path, diff: '' },
      { startKey: key, endKey: key, start: key, end: key, snippet: text },
    ),
  };
}

export async function resolveSourceAiRevision(
  file: SourceAiFile,
  signal: AbortSignal,
) {
  if (isAiCommitId(file.ref)) return file.ref;

  const { items } = await file.source.loadCommits(file.ref, undefined, signal);
  signal.throwIfAborted();
  const revision = items[0]?.id;
  if (!revision || !isAiCommitId(revision)) return;

  // A branch may have moved since the preview was fetched. Never hand Codex
  // a checkout that disagrees with the source shown alongside the question.
  const { content } = await file.source.loadFile(revision, file.path, signal);
  signal.throwIfAborted();
  if (content === file.content) return revision;
}
