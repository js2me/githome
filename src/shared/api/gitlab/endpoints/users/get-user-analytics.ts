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
  projectScan?: { checked: number; total: number };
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

  const start = Date.parse(since);
  const end = Date.parse(until);
  const projects = new Map<number, GitLabProjectDC>();
  const commits = new Map<string, GitLabCommitDC>();
  let mergedMergeRequests: GitLabMergeRequestDC[] = [];
  let paths: Record<number, string> = {};
  let partialProjects = false;
  let projectScan: GitLabUserAnalyticsDC['projectScan'];
  const snapshot = (): GitLabUserAnalyticsDC => ({
    user,
    projectPaths: paths,
    partialProjects,
    commits: [...commits.values()],
    mergedMergeRequests,
  });
  const publish = () => onProgress?.({ ...snapshot(), projectScan });
  publish();

  const updateRequests = (requests: Iterable<GitLabMergeRequestDC>) => {
    mergedMergeRequests = [...requests].filter((request) => {
      const mergedAt = Date.parse(request.merged_at ?? '');
      return mergedAt >= start && mergedAt <= end;
    });
    publish();
  };

  const updateProjects = (items: Iterable<GitLabProjectDC>) => {
    paths = { ...paths };
    for (const project of items) {
      projects.set(project.id, project);
      paths[project.id] = project.path_with_namespace;
    }
    publish();
  };

  const loadProjects = async (
    path: string,
    query: Record<string, string | boolean> = {},
  ) => {
    try {
      const items = await fetchPaginatedItems<GitLabProjectDC>(
        connection,
        path,
        { simple: true, ...query },
        signal,
        updateProjects,
      );
      updateProjects(items);
    } catch (error) {
      signal.throwIfAborted();
      if (!isUnavailable(error)) throw error;
      partialProjects = true;
    }
  };

  const [aliases] = await Promise.all([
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
    fetchPaginatedItems<GitLabMergeRequestDC>(
      connection,
      '/merge_requests',
      { scope: 'all', state: 'merged', author_id: id, updated_after: since },
      signal,
      updateRequests,
    ).then(updateRequests),
    loadProjects(`/users/${id}/contributed_projects`),
    ownProfile
      ? loadProjects('/projects', {
          membership: true,
          last_activity_after: since,
        })
      : loadProjects(`/users/${id}/projects`),
  ]);

  for (const alias of aliases) {
    if (alias.confirmed_at) emails.add(normalizeEmail(alias.email));
  }

  // Check projects with merged requests first, even if absent from the lists.
  const projectIds = new Set<number>();
  for (const request of mergedMergeRequests) {
    const projectId = request.project_id;
    if (projectId && projects.get(projectId)?.default_branch !== null)
      projectIds.add(projectId);
  }
  for (const project of projects.values()) {
    if (project.default_branch === null) continue;
    if (
      project.last_activity_at &&
      Date.parse(project.last_activity_at) < start
    )
      continue;
    projectIds.add(project.id);
  }

  const addCommits = (items: GitLabCommitDC[]) => {
    for (const commit of items) {
      const email = normalizeEmail(commit.author_email);
      if (email && emails.has(email)) commits.set(commit.id, commit);
    }
  };

  // Workers share the iterator so one slow project only occupies one slot.
  const remaining = projectIds.values();
  let checked = 0;
  projectScan = { checked, total: projectIds.size };
  publish();
  const scanCommits = async () => {
    for (const projectId of remaining) {
      signal.throwIfAborted();
      const ref = projects.get(projectId)?.default_branch;
      try {
        const items = await fetchPaginatedItems<GitLabCommitDC>(
          connection,
          `/projects/${projectId}/repository/commits`,
          { since, until, ...(ref ? { ref_name: ref } : {}) },
          signal,
          (_, batch) => {
            addCommits(batch);
            publish();
          },
        );
        addCommits(items);
      } catch (error) {
        signal.throwIfAborted();
        if (!isUnavailable(error)) throw error;
        partialProjects = true;
      }
      projectScan = { checked: ++checked, total: projectIds.size };
      publish();
    }
  };

  await Promise.all([
    ...Array.from({ length: PROJECT_CONCURRENCY }, scanCommits),
    enrichMergeRequestsWithChangeCounts(
      connection,
      (request) => request.project_id,
      mergedMergeRequests,
      signal,
      (items) => {
        mergedMergeRequests = items;
        publish();
      },
    ),
  ]);
  return snapshot();
}
