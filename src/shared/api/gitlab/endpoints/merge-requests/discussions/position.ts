import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import { buildGitLabLineRangePayload } from '@/shared/lib/gitlab/diff/line-code';

export interface DiffRefs {
  base_sha: string;
  head_sha: string;
  start_sha: string;
}

export async function commentPosition(
  refs: DiffRefs,
  input: CreateDiffCommentInput,
) {
  const lineRange = input.lineRange
    ? await buildGitLabLineRangePayload({
        filePath: input.newPath,
        start: input.lineRange.start,
        end: input.lineRange.end,
      })
    : undefined;
  const file = input.oldLine === null && input.newLine === null && !lineRange;
  return {
    position_type: file ? 'file' : 'text',
    base_sha: refs.base_sha,
    head_sha: refs.head_sha,
    start_sha: refs.start_sha,
    old_path: input.oldPath,
    new_path: input.newPath,
    ...(input.oldLine !== null ? { old_line: input.oldLine } : {}),
    ...(input.newLine !== null ? { new_line: input.newLine } : {}),
    ...(lineRange ? { line_range: lineRange } : {}),
  };
}
