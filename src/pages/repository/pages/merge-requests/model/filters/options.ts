import { createEffect, createSignal, onCleanup } from 'solid-js';
import type { Choice } from '@/features/manage-merge-request/model/picker';
import { fetchGitlabJson } from '@/shared/api/gitlab/client';
import type {
  GitLabBranchDC,
  GitLabProjectLabelDC,
  GitLabUserDC,
} from '@/shared/api/gitlab/data-contracts';
import type { IssueMilestone } from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

export type FilterFieldName =
  | 'assignee'
  | 'reviewer'
  | 'labels'
  | 'milestone'
  | 'source_branch'
  | 'target_branch';

interface Scope {
  projectId: number;
  connection: GitLabConnection;
}

export async function fetchFilterChoices(
  { projectId, connection }: Scope,
  name: FilterFieldName,
  term: string,
  signal: AbortSignal,
): Promise<Choice[]> {
  const project = `/projects/${projectId}`;
  const query = { search: term.trim() || undefined, per_page: 30 };
  switch (name) {
    case 'reviewer':
    case 'assignee': {
      const search = term.trim().replace(/^@/, '');
      const path = search.length >= 2 ? '/users' : `${project}/members/all`;
      const users = await fetchGitlabJson<GitLabUserDC[]>(connection, path, {
        query: {
          per_page: query.per_page,
          search: search.length >= 2 ? search : undefined,
        },
        signal,
      });
      return users.map((user) => ({
        id: user.username,
        name: user.name || user.username,
        user,
      }));
    }
    case 'labels': {
      const labels = await fetchGitlabJson<GitLabProjectLabelDC[]>(
        connection,
        `${project}/labels`,
        {
          query: { ...query, include_ancestor_groups: true },
          signal,
        },
      );
      return labels.map(({ name, color }) => ({ id: name, name, color }));
    }
    case 'milestone': {
      const milestones = await fetchGitlabJson<IssueMilestone[]>(
        connection,
        `${project}/milestones`,
        {
          query: { ...query, include_ancestors: true },
          signal,
        },
      );
      return milestones.map(({ title }) => ({ id: title, name: title }));
    }
    default: {
      const branches = await fetchGitlabJson<GitLabBranchDC[]>(
        connection,
        `${project}/repository/branches`,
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
