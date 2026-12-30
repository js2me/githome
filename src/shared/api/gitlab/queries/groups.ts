import type {
  GitLabGroupDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  getGroupContents,
  getGroupOverview,
} from '@/shared/api/gitlab/endpoints/groups/get-group-overview';
import {
  defineGitlabApiQuery,
  defineGitlabQuery,
  defineInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/define-query';
import { archiveFilter } from '@/shared/lib/gitlab/projects/visibility';
import { gitlabConnectionKey } from './core/keys';

export type GroupScope =
  | 'participating'
  | 'owned'
  | 'available'
  | 'inactiveGroups';

export const createAccountGroupsQuery = defineInfiniteGitlabQuery<
  GitLabGroupDC,
  { scope: GroupScope; search: string }
>(({ scope, search }) => ({
  path: '/groups',
  query: {
    ...(scope === 'owned'
      ? { owned: true }
      : { all_available: scope === 'available' }),
    active: scope !== 'inactiveGroups',
    order_by: 'name',
    sort: 'asc',
    per_page: 50,
    search: search.split('/').filter(Boolean).at(-1),
  },
}));

export const createGroupByIdQuery = defineGitlabQuery<
  GitLabGroupDC | null,
  { id: number }
>(({ id }) => ({
  path: `/groups/${id}`,
  query: { with_projects: false },
  notFoundAsNull: true,
}));

type DirectoryQuery = { groupId: number; search: string };

export const createDescendantGroupsQuery = defineInfiniteGitlabQuery<
  GitLabGroupDC,
  DirectoryQuery
>(({ groupId, search }) => ({
  path: `/groups/${groupId}/descendant_groups`,
  query: {
    search,
    all_available: true,
    order_by: 'name',
    sort: 'asc',
    per_page: 50,
  },
}));

export const createNestedProjectsQuery = defineInfiniteGitlabQuery<
  GitLabProjectDC,
  DirectoryQuery
>(({ groupId, search }) => ({
  path: `/groups/${groupId}/projects`,
  query: {
    ...archiveFilter(),
    search,
    include_subgroups: true,
    with_shared: false,
    order_by: 'name',
    sort: 'asc',
    per_page: 50,
  },
}));

export const createGroupContentsQuery = defineGitlabApiQuery<
  Awaited<ReturnType<typeof getGroupContents>>,
  { groupId: number }
>({
  queryKey: ({ connection, groupId }) => [
    'group-contents',
    ...gitlabConnectionKey(connection),
    groupId,
  ],
  queryFn: ({ connection, groupId, signal }) =>
    getGroupContents(connection, groupId, signal),
  queryOptions: { staleTime: 60_000, retry: false },
});

export const createGroupOverviewQuery = defineGitlabApiQuery<
  Awaited<ReturnType<typeof getGroupOverview>>,
  { groupPath: string }
>({
  queryKey: ({ connection, groupPath }) => [
    'group-overview',
    ...gitlabConnectionKey(connection),
    groupPath,
  ],
  queryFn: ({ connection, groupPath, signal }) =>
    getGroupOverview(connection, groupPath, signal),
});
