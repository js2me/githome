import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import { validImagePoint } from '@/shared/lib/diff/images/position';
import { buildGitLabLineRangePayload } from '@/shared/lib/gitlab/diff/line-code';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export interface DiffRefs {
  base_sha: string;
  head_sha: string;
  start_sha: string;
}

export async function commentPosition(
  refs: DiffRefs,
  input: CreateDiffCommentInput,
) {
  if (input.image) {
    const { x, y, width, height } = input.image;
    if (
      input.lineRange ||
      input.oldLine !== null ||
      input.newLine !== null ||
      !input.newPath ||
      !validImagePoint(input.image) ||
      !Number.isInteger(x) ||
      !Number.isInteger(y)
    )
      throw new LocalizedError('diff.imagePointInvalid');
    return {
      position_type: 'image',
      base_sha: refs.base_sha,
      head_sha: refs.head_sha,
      start_sha: refs.start_sha,
      old_path: input.oldPath,
      new_path: input.newPath,
      x,
      y,
      width,
      height,
    };
  }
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
