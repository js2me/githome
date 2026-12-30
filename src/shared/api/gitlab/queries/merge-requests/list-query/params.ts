import type { MergeRequestFilters } from '@/shared/lib/gitlab/merge-request-filters';
import {
  dateFields,
  positiveId,
  tokens,
} from '@/shared/lib/gitlab/merge-request-list/advanced';
import type { GitlabRestQuery } from '../../../client';

export interface RequestListParams {
  search: string;
  filter: 'opened' | 'mine' | 'closed' | 'merged' | 'all' | 'locked';
  authorUsername?: string;
  filters?: MergeRequestFilters;
}

function values(parts: string[]) {
  return parts.length > 1 ? parts : parts[0];
}

function identity(name: string, user?: string, exclude = false) {
  const byId = user?.startsWith('#') && positiveId(user.slice(1));
  const key = `${name}_${byId ? 'id' : 'username'}`;
  return {
    [exclude ? `not[${key}]` : key]: byId ? user?.slice(1) : user || undefined,
  };
}

export function requestListQuery(
  { search, filter, authorUsername, filters }: RequestListParams,
  group = false,
): GitlabRestQuery {
  const numbers =
    !group && /^!?\d+(?:\s*,\s*!?\d+)*$/.test(search)
      ? tokens(search).map((part) => part.replace(/^!/, ''))
      : [];
  const term = !numbers.length && search ? search : undefined;
  const approvals = tokens(filters?.approved_by, true);
  const byId =
    approvals.length &&
    approvals.every(
      (value) => value.startsWith('#') && positiveId(value.slice(1)),
    );
  const dates = Object.fromEntries(
    dateFields.map((field) => [field, filters?.[field]]),
  );
  return {
    ...(filter === 'mine'
      ? { scope: 'created_by_me' }
      : {
          state: filter,
          ...(filters?.scope ? { scope: filters.scope } : {}),
          ...identity('author', authorUsername),
        }),
    'assignee_username[]': filters?.assignee_id
      ? undefined
      : values(tokens(filters?.assignee, true)),
    assignee_id: filters?.assignee_id,
    reviewer_username: filters?.reviewer_id
      ? undefined
      : filters?.reviewer || undefined,
    reviewer_id: filters?.reviewer_id,
    'approved_by_usernames[]': byId ? undefined : values(approvals),
    'approved_by_ids[]': byId
      ? values(approvals.map((item) => item.slice(1)))
      : undefined,
    'approver_ids[]': values(tokens(filters?.approver_ids)),
    ...identity('merge_user', filters?.merge_user),
    labels: filters?.labels.join(',') || undefined,
    source_branch: filters?.source_branch || undefined,
    target_branch: filters?.target_branch || undefined,
    milestone: filters?.milestone || undefined,
    draft: filters?.draft ? filters.draft === 'true' : undefined,
    my_reaction_emoji: filters?.reaction,
    environment: filters?.environment,
    ...dates,
    ...identity('author', filters?.not_author, true),
    ...identity('reviewer', filters?.not_reviewer, true),
    ...(filters?.not_assignee?.startsWith('#') &&
    positiveId(filters.not_assignee.slice(1))
      ? { 'not[assignee_id]': filters.not_assignee.slice(1) }
      : {
          'not[assignee_username][]': values(
            tokens(filters?.not_assignee, true),
          ),
        }),
    'not[labels]': filters?.not_labels,
    'not[milestone]': filters?.not_milestone,
    'not[my_reaction_emoji]': filters?.not_reaction,
    ...(group
      ? {
          non_archived: filters?.non_archived === 'false' ? false : undefined,
          source_project_id: filters?.source_project_id,
        }
      : {}),
    'iids[]': values(numbers),
    search: term,
    in: term ? (filters?.search_in ?? 'title') : undefined,
    order_by: filters?.order_by ?? 'updated_at',
    sort: filters?.sort ?? 'desc',
    per_page: 20,
  };
}
