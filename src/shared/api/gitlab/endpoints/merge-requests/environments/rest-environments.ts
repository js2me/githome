import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { fetchGitlabJson, gitlabGraphql } from '../../../client';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import { httpLink } from './environment-links';
import type { EnvironmentPipeline, PipelineEnvironment } from './types';

interface Deployment {
  id: number;
  sha?: string;
  ref?: string;
  status?: string;
  updated_at?: string;
  environment: { id: number; name: string; external_url?: string | null };
  deployable?: {
    id: number;
    name?: string;
    status?: string;
    finished_at?: string | null;
    pipeline?: { id: number };
  } | null;
}

interface EnvironmentDetails {
  state?: string;
  userPermissions?: { stopEnvironment?: boolean };
}

const getEnvironmentDetails = async (
  connection: GitLabConnection,
  { projectPath, pipelineId }: EnvironmentPipeline,
  deployments: Deployment[],
  signal?: AbortSignal,
) => {
  const params = deployments.map((_, index) => `$name${index}: String!`);
  const fields = deployments.map(
    (_, index) => `env${index}: environment(name: $name${index}) {
      state userPermissions { stopEnvironment }
    }`,
  );
  const variables: Record<string, unknown> = { path: projectPath };
  const jobs: string[] = [];
  deployments.forEach(({ environment, deployable }, index) => {
    variables[`name${index}`] = environment.name;
    if (
      deployable?.status === 'manual' &&
      deployable.pipeline?.id === pipelineId &&
      deployable.name
    ) {
      params.push(`$job${index}: String!`);
      variables[`job${index}`] = deployable.name;
      jobs.push(`job${index}: job(name: $job${index}) { id canPlayJob }`);
    }
  });
  if (jobs.length) {
    params.push('$pipeline: CiPipelineID!');
    variables.pipeline = `gid://gitlab/Ci::Pipeline/${pipelineId}`;
    fields.push(`pipeline(id: $pipeline) { ${jobs.join('\n')} }`);
  }
  return gitlabGraphql<{
    project?: Partial<Record<`env${number}`, EnvironmentDetails | null>> & {
      pipeline?: Record<string, { id: string; canPlayJob?: boolean } | null>;
    };
  }>(
    connection,
    `query PipelineEnvironmentPermissions($path: ID!, ${params.join(', ')}) {
      project(fullPath: $path) { ${fields.join('\n')} }
    }`,
    variables,
    signal,
  )
    .then(({ project }) => project)
    .catch(() => {
      signal?.throwIfAborted();
      return undefined;
    });
};

export const getRestEnvironments = async (
  connection: GitLabConnection,
  pipeline: EnvironmentPipeline,
  signal?: AbortSignal,
): Promise<PipelineEnvironment[]> => {
  const { projectId, projectPath, pipelineId, sha, ref } = pipeline;
  const createdAt =
    pipeline.createdAt ||
    (
      await fetchGitlabJson<{ created_at?: string }>(
        connection,
        `/projects/${projectId}/pipelines/${pipelineId}`,
        { signal },
      )
    ).created_at;
  if (!createdAt || !Number.isFinite(Date.parse(createdAt))) return [];

  const deployments = await fetchPaginatedItems<Deployment>(
    connection,
    `/projects/${projectId}/deployments`,
    { order_by: 'updated_at', sort: 'desc', updated_after: createdAt },
    signal,
  );
  const matches = new Map<number, Deployment>();
  for (const deployment of deployments) {
    const { environment, deployable } = deployment;
    if (!environment?.id || !environment.name) continue;
    const samePipeline = deployable?.pipeline?.id === pipelineId;
    const sameRevision =
      sha && deployment.sha === sha && (!ref || deployment.ref === ref);
    if (!samePipeline && !sameRevision) continue;
    const previous = matches.get(environment.id);
    const previousSamePipeline =
      previous?.deployable?.pipeline?.id === pipelineId;
    if (
      !previous ||
      (samePipeline === previousSamePipeline
        ? deployment.id > previous.id
        : samePipeline)
    )
      matches.set(environment.id, deployment);
  }
  const entries = [...matches.values()];
  if (!entries.length) return [];
  const details = await getEnvironmentDetails(
    connection,
    pipeline,
    entries,
    signal,
  );
  const base = normalizeGitlabBaseUrl(connection.gitlabUrl);
  const projectUrl = `${base}/${projectPath.split('/').map(encodeURIComponent).join('/')}`;

  return entries.map(
    ({ environment, deployable, status, updated_at }, index) => {
      const { id, name, external_url } = environment;
      const info = details?.[`env${index}`];
      const job = details?.pipeline?.[`job${index}`];
      const manual = deployable?.status === 'manual';
      return {
        id,
        name,
        status: manual ? 'manual' : status,
        href: `${projectUrl}/-/environments/${id}`,
        appUrl:
          info?.state === 'stopped' ? undefined : httpLink(external_url, base),
        deployedAt:
          status === 'success'
            ? (deployable?.finished_at ?? updated_at)
            : undefined,
        deploy:
          manual && job?.canPlayJob && job.id.endsWith(`/${deployable.id}`)
            ? { project: projectId, id: deployable.id }
            : undefined,
        stop:
          info?.state === 'available' && info.userPermissions?.stopEnvironment
            ? { project: projectId, id }
            : undefined,
      };
    },
  );
};
