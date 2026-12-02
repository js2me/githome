import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { fetchGitlabJson, gitlabGraphql } from '../../client';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import type {
  EnvironmentDeployment,
  EnvironmentListItem,
  EnvironmentListPage,
  EnvironmentListParams,
  ProjectEnvironment,
} from './types';

interface Capabilities {
  project?: {
    environment?: { userPermissions?: { stopEnvironment?: boolean } };
    pipeline?: { job?: { id?: string; canPlayJob?: boolean } };
  };
}

async function withDeployments(
  connection: GitLabConnection,
  params: EnvironmentListParams,
  environment: ProjectEnvironment,
  signal: AbortSignal,
): Promise<ProjectEnvironment> {
  const path = `/projects/${params.projectId}/deployments`;
  const query = {
    environment: environment.name,
    sort: 'desc',
    order_by: 'id',
    per_page: 1,
  };
  const latest = async (status?: string) =>
    (
      await fetchGitlabJson<EnvironmentDeployment[]>(connection, path, {
        signal,
        query: { ...query, status },
      })
    )[0];

  try {
    const current = await latest();
    const last =
      current?.status === 'success' ? current : await latest('success');
    const job = current?.deployable;
    const manual =
      job?.status === 'manual' && job.name && job.pipeline?.id
        ? job
        : undefined;
    const permissions = await (params.canManage
      ? gitlabGraphql<Capabilities>(
          connection,
          `
        query EnvironmentListPermissions($path: ID!, $name: String!${manual ? ', $pipeline: CiPipelineID!, $job: String!' : ''}) {
          project(fullPath: $path) {
            environment(name: $name) { userPermissions { stopEnvironment } }
            ${manual ? 'pipeline(id: $pipeline) { job(name: $job) { id canPlayJob } }' : ''}
          }
        }`,
          {
            path: params.projectPath,
            name: environment.name,
            ...(manual && {
              pipeline: `gid://gitlab/Ci::Pipeline/${manual.pipeline?.id}`,
              job: manual.name,
            }),
          },
          signal,
        )
          .then(({ project }) => project)
          .catch(() => undefined)
      : Promise.resolve(undefined));
    signal.throwIfAborted();
    const canPlay =
      permissions?.pipeline?.job?.canPlayJob &&
      permissions.pipeline.job.id === `gid://gitlab/Ci::Build/${manual?.id}`;
    const canStop = permissions?.environment?.userPermissions?.stopEnvironment;
    return {
      ...environment,
      can_stop: canStop && environment.state === 'available',
      can_force_stop: canStop && environment.state === 'stopping',
      can_delete: params.canManage && environment.state === 'stopped',
      last_deployment: last && {
        ...last,
        is_last: true,
        manual_actions: canPlay && manual ? [manual] : undefined,
      },
      upcoming_deployment:
        current && current.id !== last?.id
          ? {
              ...current,
              manual_actions: !last && canPlay && manual ? [manual] : undefined,
            }
          : undefined,
    };
  } catch {
    signal.throwIfAborted();
    return environment;
  }
}

export async function getRestEnvironmentList(
  connection: GitLabConnection,
  params: EnvironmentListParams,
  perPage: number,
  signal: AbortSignal,
): Promise<EnvironmentListPage> {
  const { projectId, page, scope, folder, search } = params;
  const source = await fetchPaginatedItems<ProjectEnvironment>(
    connection,
    `/projects/${projectId}/environments`,
    search.length >= 3 ? { search } : {},
    signal,
  );
  const folderFor = (name: string) =>
    name.includes('/') ? name.split('/')[0] : '';
  const matching = source.filter(
    ({ name }) => !folder || folderFor(name) === folder,
  );
  const active = matching.filter(({ state }) => state !== 'stopped').length;
  const rows = matching.filter(
    ({ state }) => (state === 'stopped') === (scope === 'stopped'),
  );
  const groups = new Map<string, number>();
  const items: EnvironmentListItem[] = [];
  for (const entry of rows.toSorted((a, b) => a.name.localeCompare(b.name))) {
    const group = folderFor(entry.name);
    if (group && !folder) groups.set(group, (groups.get(group) ?? 0) + 1);
    else items.push({ kind: 'environment', value: entry });
  }
  items.unshift(
    ...Array.from(groups, ([name, size]) => ({
      kind: 'folder' as const,
      name,
      size,
    })),
  );
  const visible = items.slice((page - 1) * perPage, page * perPage);
  return {
    active,
    stopped: matching.length - active,
    hasNextPage: items.length > page * perPage,
    items: await Promise.all(
      visible.map(
        async (entry): Promise<EnvironmentListItem> =>
          entry.kind === 'folder'
            ? entry
            : {
                kind: 'environment',
                value: await withDeployments(
                  connection,
                  params,
                  entry.value,
                  signal,
                ),
              },
      ),
    ),
  };
}
