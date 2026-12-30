import type {
  GitLabProjectDC,
  GitLabProjectReadmeDC,
} from '@/shared/api/gitlab/data-contracts';
import { archiveFilter } from '@/shared/lib/gitlab/projects/visibility';
import type {
  FetchQueryParams,
  MaybeFalsy,
} from '@/shared/lib/query/create-fetch-query';
import { getFrequentProjectIds } from '../endpoints/projects/get-frequent-projects';
import {
  createGitlabApiQuery,
  type GitlabQueryContext,
} from './core/create-query';
import {
  defineGitlabApiQuery,
  defineGitlabListQuery,
  defineGitlabQuery,
  defineInfiniteGitlabQuery,
} from './core/define-query';
import { gitlabConnectionKey } from './core/keys';
import {
  gitlabProjectKey,
  loadProjectDetails,
  PROJECT_CACHE_OPTIONS,
} from './projects/cache';

type ProjectQueryOptions<TParams> = {
  globals: GitlabQueryContext;
  abortSignal: AbortSignal;
  params: () => MaybeFalsy<TParams>;
};

type ProjectCacheOptions = typeof PROJECT_CACHE_OPTIONS & { retry?: boolean };

const withProjectCache =
  <TParams, TQuery>(
    create: (
      options: ProjectQueryOptions<TParams> & {
        queryOptions: ProjectCacheOptions;
      },
    ) => TQuery,
    queryOptions: ProjectCacheOptions = PROJECT_CACHE_OPTIONS,
  ) =>
  (options: ProjectQueryOptions<TParams>) =>
    create({ ...options, queryOptions });

export const createFrequentProjectIdsQuery = (
  globals: GitlabQueryContext,
  abortSignal: AbortSignal,
) =>
  createGitlabApiQuery({
    globals,
    abortSignal,
    params: () => ({}),
    queryKey: ({ connection }) => [
      'frecent-projects',
      ...gitlabConnectionKey(connection),
    ],
    queryFn: ({ connection, signal }) =>
      getFrequentProjectIds(connection, signal),
    // Older GitLab versions may not have this GraphQL field.
    queryOptions: { ...PROJECT_CACHE_OPTIONS, retry: false },
  });

export const createProjectRawReadmeQuery = defineGitlabQuery<
  GitLabProjectReadmeDC | null,
  { projectId: number; ref: string; filePath: string }
>(({ projectId, ref, filePath }) => ({
  path: `/projects/${projectId}/repository/files/${encodeURIComponent(filePath)}/raw`,
  query: { ref },
  responseType: 'text',
  notFoundAsNull: true,
}));

export const createProjectReadmeQuery = defineGitlabQuery<
  GitLabProjectReadmeDC | null,
  { projectId: number; ref: string }
>(({ projectId, ref }) => ({
  path: `/projects/${projectId}/repository/readme`,
  query: { ref },
  notFoundAsNull: true,
}));

export const createProjectQuery = defineGitlabApiQuery<
  GitLabProjectDC,
  { projectId: number | string }
>({
  queryKey: ({ connection, projectId }) =>
    gitlabProjectKey(connection, projectId),
  queryFn: ({ connection, projectId, signal }) =>
    loadProjectDetails(connection, projectId, signal),
  queryOptions: PROJECT_CACHE_OPTIONS,
});

export const createProjectPaletteQuery = withProjectCache(
  defineGitlabQuery<GitLabProjectDC[], { term: string }>(({ term }) => ({
    path: '/projects',
    query: {
      ...archiveFilter(),
      per_page: 8,
      simple: true,
      order_by: 'last_activity_at',
      ...(term
        ? { search: term.split('/').filter(Boolean).at(-1) }
        : { starred: true }),
    },
  })),
  { ...PROJECT_CACHE_OPTIONS, retry: false },
);

type BuildProjectListParamsOptions = {
  tab:
    | 'contributed'
    | 'starred'
    | 'personal'
    | 'member'
    | 'inactive'
    | 'accessible';
  search?: string;
  topic?: string;
  perPage: number;
  userId: number | null | undefined;
};

const buildProjectListParams = ({
  tab,
  perPage,
  userId,
  search,
  topic,
}: BuildProjectListParamsOptions): Pick<
  FetchQueryParams,
  'path' | 'query'
> | null => {
  // GitLab's contributed_projects endpoint has no search parameter.
  const term =
    tab === 'contributed'
      ? undefined
      : search?.split('/').filter(Boolean).at(-1);
  const query = {
    ...(topic && tab !== 'contributed' ? { topic } : {}),
    ...(term ? { search: term, search_namespaces: true } : {}),
    ...(tab === 'inactive' ? {} : archiveFilter()),
    order_by: 'last_activity_at',
    sort: 'desc',
    per_page: perPage,
    simple: false,
  } as const;

  switch (tab) {
    case 'contributed':
      if (!userId) {
        return null;
      }

      return {
        path: `/users/${userId}/contributed_projects`,
        query,
      };
    case 'starred':
      return {
        path: '/projects',
        query: { ...query, starred: true },
      };
    case 'personal':
      return {
        path: '/projects',
        query: { ...query, owned: true },
      };
    case 'member':
      return {
        path: '/projects',
        query: { ...query, membership: true },
      };
    case 'accessible':
      return { path: '/projects', query };
    case 'inactive':
      return {
        path: '/projects',
        query: { ...query, membership: true, active: false },
      };
  }
};

export const createAccountProjectsQuery = withProjectCache(
  defineInfiniteGitlabQuery<GitLabProjectDC, BuildProjectListParamsOptions>(
    buildProjectListParams,
  ),
);

export const createAccountProjectCountQuery = withProjectCache(
  defineGitlabListQuery<GitLabProjectDC, BuildProjectListParamsOptions>(
    buildProjectListParams,
  ),
);
