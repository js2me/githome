import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { parseUserReference } from '@/shared/lib/navigation/user-profile';
import {
  fetchGitlabJson,
  GitLabApiError,
  normalizeGitlabBaseUrl,
} from '../../client';
import type {
  GitLabCommitDC,
  GitLabMergeRequestDC,
  GitLabProjectAnalyticsDC,
  GitLabProjectDC,
} from '../../data-contracts';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import { getUserProfile } from '../get-user-profile';
import { enrichMergeRequestsWithChangeCounts } from '../projects/get-project-analytics';

type Target = NonNullable<ReturnType<typeof parseUserReference>>;
type Profile = NonNullable<Awaited<ReturnType<typeof getUserProfile>>>;
type AnalyticsUser = Profile & {
  email?: string | null;
  commit_email?: string | null;
};
type UserEmail = { id: number; email: string; confirmed_at?: string | null };

export type GitLabUserAnalyticsDC = GitLabProjectAnalyticsDC & {
  user: Pick<Profile, 'name' | 'username' | 'id'>;
  projectPaths: Record<number, string>;
  partialProjects: boolean;
};

const PROJECT_CONCURRENCY = 6;

const isUnavailable = (error: unknown) =>
  error instanceof GitLabApiError && [403, 404].includes(error.status);

const normalizeEmail = (email?: string | null) => email?.trim().toLowerCase();

export async function getUserAnalytics(
  connection: GitLabConnection,
  target: Target,
  since: string,
  until: string,
  signal: AbortSignal,
  onProgress?: (analytics: GitLabUserAnalyticsDC) => void,
): Promise<GitLabUserAnalyticsDC> {
  const current = await fetchGitlabJson<AnalyticsUser>(connection, '/user', {
    signal,
    cache: 'no-store',
  });
  const ownProfile =
    current.id === target.id ||
    current.username.toLowerCase() === target.username?.toLowerCase();
  const profile: AnalyticsUser | null = ownProfile
    ? current
    : await getUserProfile(connection, target, signal);
  if (!profile) throw new LocalizedError('users.notFound');

  const { id, name, username } = profile;
  const user = { id, name, username };
  const emails = new Set(
    [profile.email, profile.public_email, profile.commit_email].map(
      normalizeEmail,
    ),
  );
  const host = new URL(normalizeGitlabBaseUrl(connection.gitlabUrl)).hostname;
  emails.add(normalizeEmail(`${id}-${username}@users.noreply.${host}`));

  let partialProjects = false;
  const loadProjects = async (
    path: string,
    query: Record<string, string | boolean> = {},
  ) => {
    try {
      return await fetchPaginatedItems<GitLabProjectDC>(
        connection,
        path,
        query,
        signal,
      );
    } catch (error) {
      signal.throwIfAborted();
      if (!isUnavailable(error)) throw error;
      partialProjects = true;
      return [];
    }
  };

  const [requests, contributed, otherProjects, aliases] = await Promise.all([
    fetchPaginatedItems<GitLabMergeRequestDC>(
      connection,
      '/merge_requests',
      { scope: 'all', state: 'merged', author_id: id, updated_after: since },
      signal,
    ),
    loadProjects(`/users/${id}/contributed_projects`),
    ownProfile
      ? loadProjects('/projects', { membership: true })
      : loadProjects(`/users/${id}/projects`),
    ownProfile
      ? fetchPaginatedItems<UserEmail>(
          connection,
          '/user/emails',
          {},
          signal,
          undefined,
          'no-store',
        ).catch((error) => {
          signal.throwIfAborted();
          if (!isUnavailable(error)) throw error;
          return [];
        })
      : [],
  ]);

  for (const alias of aliases) {
    if (alias.confirmed_at) emails.add(normalizeEmail(alias.email));
  }
  const start = Date.parse(since);
  const end = Date.parse(until);
  let mergedMergeRequests = requests.filter((request) => {
    const mergedAt = Date.parse(request.merged_at ?? '');
    return mergedAt >= start && mergedAt <= end;
  });

  const projects = new Map(
    [...contributed, ...otherProjects].map((project) => [project.id, project]),
  );
  const paths = Object.fromEntries(
    [...projects.values()].map((project) => [
      project.id,
      project.path_with_namespace,
    ]),
  );
  const projectIds = new Set(projects.keys());
  for (const request of mergedMergeRequests) {
    if (request.project_id) projectIds.add(request.project_id);
  }

  const commits = new Map<string, GitLabCommitDC>();
  const snapshot = (): GitLabUserAnalyticsDC => ({
    user,
    projectPaths: paths,
    partialProjects,
    commits: [...commits.values()],
    mergedMergeRequests,
  });
  const publish = () => onProgress?.(snapshot());
  publish();

  const loadCommits = async (projectId: number) => {
    const project = projects.get(projectId);
    if (project?.default_branch === null) return [];
    const ref = project?.default_branch;
    try {
      return await fetchPaginatedItems<GitLabCommitDC>(
        connection,
        `/projects/${projectId}/repository/commits`,
        { since, until, ...(ref ? { ref_name: ref } : {}) },
        signal,
      );
    } catch (error) {
      signal.throwIfAborted();
      if (!isUnavailable(error)) throw error;
      partialProjects = true;
      return [];
    }
  };

  const scanCommits = async () => {
    const ids = [...projectIds];
    for (let offset = 0; offset < ids.length; offset += PROJECT_CONCURRENCY) {
      signal.throwIfAborted();
      const batch = ids.slice(offset, offset + PROJECT_CONCURRENCY);
      for (const commit of (await Promise.all(batch.map(loadCommits))).flat()) {
        const email = normalizeEmail(commit.author_email);
        if (email && emails.has(email)) commits.set(commit.id, commit);
      }
      publish();
    }
  };

  await Promise.all([
    scanCommits(),
    enrichMergeRequestsWithChangeCounts(
      connection,
      (request) => request.project_id,
      mergedMergeRequests,
      signal,
      (items) => {
        mergedMergeRequests = items;
        publish();
      },
    ).then((items) => {
      mergedMergeRequests = items;
    }),
  ]);
  return snapshot();
}
