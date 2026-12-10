import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { StatusActionNode } from './status-action';

interface PageInfo {
  endCursor: string | null;
  hasNextPage: boolean;
}

export interface ConnectionPage<T> {
  nodes: (T | null)[];
  pageInfo: PageInfo;
}

export interface NamedNode {
  name: string | null;
}

interface DetailedStatusNode {
  action?: StatusActionNode | null;
}

interface StageNode extends NamedNode {
  detailedStatus?: DetailedStatusNode | null;
}

export interface PipelineRelationNode extends NamedNode {
  id: string;
  path: string | null;
  status: string;
  sha: string | null;
  ref: string | null;
  source: string | null;
  project?: { id: string; fullPath: string } | null;
  cancelable?: boolean;
  retryable?: boolean;
  userPermissions?: {
    updatePipeline?: boolean;
    cancelPipeline?: boolean;
  } | null;
  detailedStatus?: DetailedStatusNode | null;
}

export interface GraphJobNode extends NamedNode {
  id: string | null;
  kind: string;
  status: string | null;
  stage?: NamedNode | null;
  webPath?: string | null;
  schedulingType?: string | null;
  retried?: boolean | null;
  allowFailure?: boolean;
  createdAt?: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  duration?: number | null;
  queuedDuration?: number | null;
  failureMessage?: string | null;
  needs?: ConnectionPage<NamedNode> | null;
  detailedStatus?: DetailedStatusNode | null;
  downstreamPipeline?: PipelineRelationNode | null;
}

export interface GraphPage {
  project?: {
    pipeline?: {
      jobs?: ConnectionPage<GraphJobNode> | null;
      manualJobs?: ConnectionPage<{ id: string }> | null;
      stages?: ConnectionPage<StageNode> | null;
      upstream?: PipelineRelationNode | null;
      sourceJob?: NamedNode | null;
      totalJobs?: number;
    } | null;
  } | null;
}

export interface JobNeedsPage {
  project?: {
    pipeline?: {
      job?: { needs?: ConnectionPage<NamedNode> | null } | null;
    } | null;
  } | null;
}

const connectionFields = 'pageInfo { endCursor hasNextPage }';

export const nextCursor = <T>(
  page: ConnectionPage<T> | null | undefined,
  seen: Set<string>,
) => {
  if (!page?.pageInfo.hasNextPage) return null;
  const { endCursor } = page.pageInfo;
  if (!endCursor || seen.has(endCursor))
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidNextPageNumber');
  seen.add(endCursor);
  return endCursor;
};

export const graphQuery = (confirmation: boolean) => `
  query PipelineGraphMetadata(
    $path: ID!,
    $id: CiPipelineID!,
    $jobsAfter: String,
    $stagesAfter: String,
    $manualAfter: String,
    $fetchManual: Boolean!,
    $fetchJobs: Boolean!,
    $fetchStages: Boolean!,
    $firstPage: Boolean!
  ) {
    project(fullPath: $path) {
      pipeline(id: $id) {
        manualJobs: jobs(first: 100, after: $manualAfter, whenExecuted: ["manual"], retried: false) @include(if: $fetchManual) {
          nodes { id }
          ${connectionFields}
        }
        stages(first: 100, after: $stagesAfter) @include(if: $fetchStages) {
          nodes { name detailedStatus { action { path icon method } } }
          ${connectionFields}
        }
        jobs(first: 100, after: $jobsAfter, retried: false) @include(if: $fetchJobs) {
          nodes {
            id name kind status webPath schedulingType
            stage { name }
            needs(first: 100) { nodes { name } ${connectionFields} }
            detailedStatus { action { path icon method ${confirmation ? 'confirmationMessage' : ''} } }
            downstreamPipeline { ...PipelineRelation }
          }
          ${connectionFields}
        }
        upstream @include(if: $firstPage) { ...PipelineRelation }
        sourceJob @include(if: $firstPage) { name }
        totalJobs @include(if: $firstPage)
      }
    }
  }

  fragment PipelineRelation on Pipeline {
    id name path status ref sha source cancelable retryable
    project { id fullPath }
    userPermissions { cancelPipeline updatePipeline }
    detailedStatus { action { path icon method } }
  }
`;

export const jobNeedsQuery = `
  query PipelineGraphJobNeeds($path: ID!, $id: CiPipelineID!, $job: JobID!, $after: String!) {
    project(fullPath: $path) {
      pipeline(id: $id) {
        job(id: $job) {
          needs(first: 100, after: $after) {
            nodes { name }
            ${connectionFields}
          }
        }
      }
    }
  }
`;
export const jobHistoryQuery = `
  query PipelineJobHistory($path: ID!, $id: CiPipelineID!, $after: String) {
    project(fullPath: $path) {
      pipeline(id: $id) {
        jobs(first: 100, after: $after) {
          nodes {
            id name kind status webPath retried allowFailure
            stage { name }
            createdAt startedAt finishedAt duration queuedDuration failureMessage
            downstreamPipeline {
              id name path status ref sha source
              project { id fullPath }
            }
          }
          ${connectionFields}
        }
      }
    }
  }
`;
