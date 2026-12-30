import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { serverVersion } from '../../administration/version';

// GitLab 19.7 supports selected draft IDs and assigns the reviewer on
// submission. Unknown servers use individual notes and no extra writes.
export async function reviewSupport(
  connection: GitLabConnection,
  signal?: AbortSignal,
) {
  const supported = (await serverVersion(connection, signal))?.atLeast(19, 7);
  return supported == null ? 'unknown' : supported ? 'modern' : 'legacy';
}
