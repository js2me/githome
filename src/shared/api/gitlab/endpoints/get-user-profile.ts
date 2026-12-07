import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { parseUserReference } from '@/shared/lib/navigation/user-profile';
import { fetchGitlabJson, GitLabApiError } from '../client';
import type { GitLabUserDC } from '../data-contracts';

export type GitLabUserProfile = GitLabUserDC & {
  bio?: string | null;
  location?: string | null;
  organization?: string | null;
  public_email?: string | null;
  pronouns?: string | null;
  job_title?: string | null;
  created_at?: string | null;
  web_url?: string | null;
  website_url?: string | null;
};

export async function getUserProfile(
  connection: GitLabConnection,
  target: NonNullable<ReturnType<typeof parseUserReference>>,
  signal: AbortSignal,
) {
  try {
    let id = target.id;
    const { username } = target;
    if (username) {
      const users = await fetchGitlabJson<GitLabUserDC[]>(
        connection,
        '/users',
        {
          query: { username },
          signal,
        },
      );
      id = users.find(
        (user) => user.username.toLowerCase() === username.toLowerCase(),
      )?.id;
    }
    if (!id || !Number.isSafeInteger(id) || id < 1) return null;
    return await fetchGitlabJson<GitLabUserProfile>(
      connection,
      `/users/${id}`,
      {
        signal,
      },
    );
  } catch (error) {
    if (error instanceof GitLabApiError && error.status === 404) return null;
    throw error;
  }
}
