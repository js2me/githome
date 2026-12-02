import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql } from '../../client';
import type {
  EnvironmentActor,
  EnvironmentDeployment,
  EnvironmentJob,
} from './types';

type User = {
  id: string;
  name: string;
  username: string;
  avatarUrl?: string;
  webUrl?: string;
};
type Pipeline = { id: string; path?: string };
type Job = {
  id: string;
  name: string;
  webPath?: string;
  retryPath?: string;
  playable?: boolean;
};
type Node = {
  id: string;
  iid: number;
  status: string;
  ref?: string;
  tag?: boolean;
  webPath?: string;
  createdAt?: string;
  finishedAt?: string;
  triggerer?: User | null;
  job?: Job & {
    pipeline?: Pipeline & { jobs?: { nodes?: Job[] } };
    downstreamPipeline?: Pipeline;
  };
  commit?: {
    id: string;
    shortId?: string;
    message?: string;
    webUrl?: string;
    authorName?: string;
    author?: User | null;
  } | null;
};

interface Result {
  project?: {
    environment?: {
      id: string;
      lastDeployment?: { id: string; job?: { name: string } };
      deployments: {
        nodes: Node[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      };
    };
  };
}

export interface DeploymentHistoryParams {
  projectId: number;
  projectPath: string;
  environmentId: number;
  environmentName: string;
  canManage?: boolean;
  orderBy: 'created' | 'finished';
  direction: 'asc' | 'desc';
  page: number;
  cursor?: string;
}

const actor = 'id name username avatarUrl webUrl';
const query = `
  query GitHomeEnvironmentHistory(
    $path: ID!, $name: String!, $after: String, $first: Int!,
    $orderBy: DeploymentsOrderByInput, $statuses: [DeploymentStatus!]
  ) {
    project(fullPath: $path) {
      environment(name: $name) {
        id
        lastDeployment(status: SUCCESS) { id job { name } }
        deployments(first: $first, after: $after, orderBy: $orderBy, statuses: $statuses) {
          pageInfo { endCursor hasNextPage }
          nodes {
            id iid status ref tag webPath createdAt finishedAt
            triggerer { ${actor} }
            commit { id shortId message webUrl authorName author { ${actor} } }
            job {
              id name webPath retryPath
              pipeline {
                id path
                ... on Pipeline {
                  jobs(whenExecuted: ["manual"], retried: false) { nodes { id name webPath playable } }
                }
              }
              downstreamPipeline { id path }
            }
          }
        }
      }
    }
  }
`;

function numericId(gid?: string) {
  const id = Number(gid?.match(/\/([1-9]\d*)$/)?.[1]);
  return Number.isSafeInteger(id) ? id : undefined;
}

function user(value?: User | null): EnvironmentActor | undefined {
  if (!value) return;
  return {
    id: numericId(value.id) ?? 0,
    name: value.name,
    username: value.username,
    avatar_url: value.avatarUrl,
    web_url: value.webUrl,
  };
}

function manualJobs(
  jobs: Job[] | undefined,
  lastJob?: string,
): EnvironmentJob[] {
  if (!lastJob) return [];
  return (jobs ?? [])
    .filter((job) => job.playable && job.name !== lastJob && job.webPath)
    .map((job) => ({
      id: numericId(job.id),
      name: job.name,
      play_path: `${job.webPath}/play`,
    }));
}

function normalize(
  node: Node,
  id: number,
  last?: { id: string; job?: { name: string } },
): EnvironmentDeployment {
  const job = node.job;
  const pipeline = job?.downstreamPipeline ?? job?.pipeline;
  const pipelineId = numericId(pipeline?.id);
  const commit = node.commit;
  return {
    id,
    iid: node.iid,
    status: node.status.toLowerCase(),
    ref: node.ref,
    tag: node.tag,
    sha: commit?.id,
    web_path: node.webPath,
    created_at: node.createdAt,
    finished_at: node.finishedAt,
    user: user(node.triggerer),
    is_last: node.id === last?.id,
    commit: commit
      ? {
          title: commit.message?.split(/\r?\n/, 1)[0],
          short_id: commit.shortId,
          commit_path: commit.webUrl,
          author: user(commit.author),
          author_name: commit.authorName,
        }
      : undefined,
    deployable: job
      ? {
          id: numericId(job.id),
          name: job.name,
          web_path: job.webPath,
          retry_path: job.retryPath,
          pipeline: pipelineId
            ? { id: pipelineId, web_url: pipeline?.path }
            : undefined,
        }
      : undefined,
    manual_actions: manualJobs(job?.pipeline?.jobs?.nodes, last?.job?.name),
  };
}

export async function getGraphqlHistory(
  connection: GitLabConnection,
  params: DeploymentHistoryParams,
  pageSize: number,
  signal: AbortSignal,
) {
  const {
    environmentName,
    environmentId,
    projectPath,
    orderBy,
    direction,
    cursor,
  } = params;
  const result = await gitlabGraphql<Result>(
    connection,
    query,
    {
      path: projectPath,
      name: environmentName,
      first: pageSize,
      after: cursor,
      orderBy: {
        [orderBy === 'created' ? 'createdAt' : 'finishedAt']:
          direction.toUpperCase(),
      },
      statuses:
        orderBy === 'finished'
          ? ['SUCCESS', 'FAILED', 'CANCELED', 'SKIPPED']
          : [],
    },
    signal,
  );
  const environment = result.project?.environment;
  const deployments = environment?.deployments;
  if (
    !environment ||
    numericId(environment.id) !== environmentId ||
    !Array.isArray(deployments?.nodes)
  ) {
    throw new Error('Invalid GitLab deployment history');
  }
  return {
    items: deployments.nodes.flatMap((node) => {
      const id = numericId(node.id);
      return id ? [normalize(node, id, environment.lastDeployment)] : [];
    }),
    hasNextPage:
      deployments.pageInfo.hasNextPage &&
      Boolean(deployments.pageInfo.endCursor),
    nextCursor: deployments.pageInfo.endCursor ?? undefined,
  };
}
