import { createEffect, createSignal, onCleanup } from 'solid-js';
import type { Choice } from '@/features/manage-merge-request/model/picker';
import { fetchGitlabJson } from '@/shared/api/gitlab/client';
import type {
  GitLabBranchDC,
  GitLabProjectDC,
  GitLabProjectLabelDC,
  GitLabUserDC,
} from '@/shared/api/gitlab/data-contracts';
import type { IssueMilestone } from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { isOnline } from '@/shared/lib/query/connectivity';

export type FilterFieldName =
  | 'assignee'
  | 'source_project_id'
  | 'reviewer'
  | 'merge_user'
  | 'approved_by'
  | 'approver_ids'
  | 'not_author'
  | 'not_reviewer'
  | 'not_assignee'
  | 'not_labels'
  | 'not_milestone'
  | 'reaction'
  | 'not_reaction'
  | 'labels'
  | 'milestone'
  | 'source_branch'
  | 'target_branch';

interface Scope {
  projectId: number | null;
  groupId?: number | null;
  branches?: string[];
  connection: GitLabConnection;
}

export async function fetchFilterChoices(
  { projectId, groupId, branches: knownBranches, connection }: Scope,
  name: FilterFieldName,
  term: string,
  signal: AbortSignal,
): Promise<Choice[]> {
  const resource = groupId ? `/groups/${groupId}` : `/projects/${projectId}`;
  const query = { search: term.trim() || undefined, per_page: 30 };
  switch (name) {
    case 'source_project_id': {
      if (!groupId) return [];
      const projects = await fetchGitlabJson<GitLabProjectDC[]>(
        connection,
        `${resource}/projects`,
        {
          query: {
            ...query,
            include_subgroups: true,
            with_shared: false,
            order_by: 'name',
            sort: 'asc',
          },
          signal,
        },
      );
      return projects.map((project) => ({
        id: String(project.id),
        name: `${project.path_with_namespace} · #${project.id}`,
      }));
    }
    case 'reaction':
    case 'not_reaction':
      return [
        'thumbsup',
        'thumbsdown',
        'eyes',
        'heart',
        'tada',
        'rocket',
        'white_check_mark',
      ].map((name) => ({ name, id: name }));
    case 'not_author':
    case 'not_assignee':
    case 'not_reviewer':
    case 'approved_by':
    case 'merge_user':
    case 'approver_ids':
    case 'reviewer':
    case 'assignee': {
      const search = term.trim().replace(/^@/, '');
      const path = search.length >= 2 ? '/users' : `${resource}/members/all`;
      const users = await fetchGitlabJson<GitLabUserDC[]>(connection, path, {
        query: {
          per_page: query.per_page,
          search: search.length >= 2 ? search : undefined,
        },
        signal,
      });
      return users.map((user) => ({
        id: name === 'approver_ids' ? String(user.id) : user.username,
        name: user.name || user.username,
        user,
      }));
    }
    case 'not_labels':
    case 'labels': {
      const labels = await fetchGitlabJson<GitLabProjectLabelDC[]>(
        connection,
        `${resource}/labels`,
        {
          query: {
            ...query,
            include_ancestor_groups: true,
            ...(groupId
              ? { include_descendant_groups: true, only_group_labels: false }
              : {}),
          },
          signal,
        },
      );
      return [
        ...new Map(
          labels.map(({ name, color }) => [name, { id: name, name, color }]),
        ).values(),
      ];
    }
    case 'not_milestone':
    case 'milestone': {
      const milestones = await fetchGitlabJson<IssueMilestone[]>(
        connection,
        `${resource}/milestones`,
        {
          query: {
            ...query,
            include_ancestors: true,
            ...(groupId ? { include_descendants: true } : {}),
          },
          signal,
        },
      );
      return [...new Set(milestones.map(({ title }) => title))].map((name) => ({
        id: name,
        name,
      }));
    }
    default: {
      if (groupId)
        return [...new Set(knownBranches)]
          .filter(Boolean)
          .map((name) => ({ id: name, name, branch: true }));
      const branches = await fetchGitlabJson<GitLabBranchDC[]>(
        connection,
        `${resource}/repository/branches`,
        { query, signal },
      );
      return branches.map((branch) => ({
        id: branch.name,
        name: branch.name,
        branch: true,
        primary: branch.default,
      }));
    }
  }
}

// Only the open picker fetches suggestions. Large repositories can have thousands of branches.
export function createFilterChoices(
  scope: Scope,
  name: FilterFieldName,
  term: () => string | null,
) {
  const [choices, setChoices] = createSignal<Choice[]>([]);
  const [status, setStatus] = createSignal<'loading' | 'failed' | 'ready'>(
    'ready',
  );
  createEffect(() => {
    const text = term();
    setChoices([]);
    if (text === null) return;
    const controller = new AbortController();
    setStatus('loading');
    const timer = setTimeout(
      async () => {
        try {
          if (
            !isOnline() &&
            !scope.branches &&
            name !== 'reaction' &&
            name !== 'not_reaction'
          ) {
            setStatus('failed');
            return;
          }
          const result = await fetchFilterChoices(
            scope,
            name,
            text,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setChoices(result);
          setStatus('ready');
        } catch {
          if (!controller.signal.aborted) setStatus('failed');
        }
      },
      text ? 200 : 0,
    );
    onCleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
  });
  return { choices, status };
}
