import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { fetchGitlabJson } from '../../client';

// Treat development builds and version endpoints blocked by server policy
// as unknown. A successful trial write cannot establish feature support.
export async function serverVersion(
  connection: GitLabConnection,
  signal?: AbortSignal,
) {
  try {
    const { version } = await fetchGitlabJson<{ version?: string }>(
      connection,
      '/version',
      { signal, cache: 'no-store' },
    );
    const match =
      typeof version === 'string' &&
      /^(\d+)\.(\d+)\.\d+(?:-ee|-ce)?$/.exec(version);
    if (!match) return;
    const [major, minor] = match.slice(1).map(Number);
    if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor)) return;
    return {
      atLeast: (requiredMajor: number, requiredMinor: number) =>
        major > requiredMajor ||
        (major === requiredMajor && minor >= requiredMinor),
    };
  } catch {
    signal?.throwIfAborted();
  }
}
