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

interface EnvironmentActionsResult {
  project?: {
    environment?: EnvironmentDetails | null;
    pipeline?: { job?: { id: string; canPlayJob?: boolean } | null } | null;
  } | null;
}

const getEnvironmentDetails = async (
  connection: GitLabConnection,
  { projectPath, pipelineId }: EnvironmentPipeline,
  { environment, deployable }: Deployment,
  signal?: AbortSignal,
) => {
  const jobName =
    deployable?.status === 'manual' && deployable.pipeline?.id === pipelineId
      ? deployable.name
      : undefined;
  return gitlabGraphql<EnvironmentActionsResult>(
    connection,
    `query PipelineEnvironmentPermissions($path: ID!, $name: String!${jobName ? ', $pipeline: CiPipelineID!, $job: String!' : ''}) {
      project(fullPath: $path) {
        environment(name: $name) { state userPermissions { stopEnvironment } }
        ${jobName ? 'pipeline(id: $pipeline) { job(name: $job) { id canPlayJob } }' : ''}
      }
    }`,
    {
      path: projectPath,
      name: environment.name,
      ...(jobName && {
        pipeline: `gid://gitlab/Ci::Pipeline/${pipelineId}`,
        job: jobName,
      }),
    },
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
  // GitLab permits Environment.userPermissions only once per GraphQL request.
  const details = await Promise.all(
    entries.map((entry) =>
      getEnvironmentDetails(connection, pipeline, entry, signal),
    ),
  );
  const base = normalizeGitlabBaseUrl(connection.gitlabUrl);
  const projectUrl = `${base}/${projectPath.split('/').map(encodeURIComponent).join('/')}`;

  return entries.map(
    ({ environment, deployable, status, updated_at }, index) => {
      const { id, name, external_url } = environment;
      const info = details[index]?.environment;
      const job = details[index]?.pipeline?.job;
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
