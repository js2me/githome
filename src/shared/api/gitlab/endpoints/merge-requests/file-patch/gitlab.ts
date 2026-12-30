import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  buildGitlabPath,
  buildMergeRequestWebPath,
  gitlabWebFetch,
} from '../../../client';
import type {
  GitLabDiffsBatchFileDC,
  GitLabHighlightedDiffLineDC,
} from '../../../data-contracts';
import {
  checkText,
  readPatchResponse,
} from '../../repository/compare/patch/limits';

export interface PatchTarget {
  projectId: number;
  sourceProjectId: number;
  projectPath: string;
  iid: number;
  versionId?: number;
  comparison?: boolean;
  base: string;
  head: string;
}

interface DiffFile extends GitLabDiffsBatchFileDC {
  diff_refs?: { base_sha: string; head_sha: string };
}

function getMarker(type: GitLabHighlightedDiffLineDC['type']) {
  return type === 'new' ? '+' : type === 'old' ? '-' : ' ';
}

function isPosition(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

// GitLab's DiffLineEntity.text includes the leading diff marker. Never use
// rich_text here — it can contain HTML syntax highlighting and entities.
export function fromGitLabLines(lines: GitLabHighlightedDiffLineDC[]) {
  const output: string[] = [];
  let body: string[] = [];
  let before = 0,
    after = 0,
    oldCount = 0,
    newCount = 0;
  const flush = () => {
    if (body.length) {
      output.push(
        `@@ -${before},${oldCount} +${after},${newCount} @@`,
        body.join('\n'),
      );
    }
    body = [];
    before = after = oldCount = newCount = 0;
  };
  for (const { type, text, old_line, new_line } of lines) {
    if (type === 'match') {
      flush();
      continue;
    }
    if (type === 'new-nonewline' || type === 'old-nonewline') {
      if (body.length) body.push('\\ No newline at end of file');
      continue;
    }
    const marker = getMarker(type);
    if (
      typeof text !== 'string' ||
      !text.startsWith(marker) ||
      text.includes('\n')
    )
      return;
    if (marker !== '+') {
      if (!isPosition(old_line)) return;
      before ||= old_line;
      if (old_line !== before + oldCount++) return;
    }
    if (marker !== '-') {
      if (!isPosition(new_line)) return;
      after ||= new_line;
      if (new_line !== after + newCount++) return;
    }
    body.push(text);
  }
  flush();
  return output.join('\n');
}

export async function getGitLabPatch(
  connection: GitLabConnection,
  target: PatchTarget,
  change: ReviewFileChange,
  signal: AbortSignal,
) {
  const { projectPath, iid, versionId, base, head } = target;
  const route = buildMergeRequestWebPath(
    projectPath,
    iid,
    'diff_for_path.json',
  );
  const url = buildGitlabPath(route, {
    old_path: change.old_path,
    new_path: change.new_path,
    diff_id: versionId,
    diff_head: true,
    w: 0,
    view: 'inline',
  });
  const response = await gitlabWebFetch(connection, url, signal, {
    cache: 'no-store',
  });
  const data = JSON.parse(await readPatchResponse(response, signal, true)) as {
    diff_files?: DiffFile[];
    merge_request_diff?: { id: number };
  };
  const file = data.diff_files?.find(
    (f) => f.old_path === change.old_path && f.new_path === change.new_path,
  );
  if (!file || file.too_large || file.collapsed) return;
  // Older web serializers omit diff_refs. Only a pinned MR version can
  // identify its patch in that case, never a moving latest version.
  if (file.diff_refs) {
    if (file.diff_refs.base_sha !== base || file.diff_refs.head_sha !== head)
      return;
  } else if (!versionId || data.merge_request_diff?.id !== versionId) return;
  const patch =
    file.diff ||
    (file.highlighted_diff_lines &&
      fromGitLabLines(file.highlighted_diff_lines));
  if (patch && /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/m.test(patch))
    return checkText(patch, true);
}
