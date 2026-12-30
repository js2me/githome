import type { ReviewNote } from '@/shared/api/forge/review-contracts';

// Older GitLab versions expose only the deprecated confidential flag.
export function internalNote(
  note?: Pick<ReviewNote, 'internal' | 'confidential'>,
) {
  return note?.internal === true || note?.confidential === true;
}
