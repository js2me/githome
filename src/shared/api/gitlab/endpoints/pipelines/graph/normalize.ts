import type {
  GitLabJobDC,
  GitLabPipelineRelationDC,
} from '../../../data-contracts';
import type { GraphJobNode, PipelineRelationNode } from './graphql';

import { statusAction } from './status-action';

export const globalIdNumber = (value?: string | null) => {
  const match = value?.match(/^gid:\/\/gitlab\/[^/]+\/([1-9]\d*)$/);
  const id = match && Number(match[1]);
  if (id && Number.isSafeInteger(id)) return id;
};

const webUrl = (baseUrl: string, path?: string | null) => {
  if (!path || !URL.canParse(path, baseUrl)) return;
  const url = new URL(path, baseUrl);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    return;
  return url.href;
};

export const normalizePipelineRelation = (
  node: PipelineRelationNode | null | undefined,
  baseUrl: string,
  jobName?: string | null,
): GitLabPipelineRelationDC | null => {
  const id = globalIdNumber(node?.id);
  const href = webUrl(baseUrl, node?.path);
  if (!id || !node || !href) return null;
  const action = statusAction(node.detailedStatus?.action);
  const mayUpdate = node.userPermissions?.updatePipeline;
  const actionFromPermissions =
    node.cancelable && (mayUpdate || node.userPermissions?.cancelPipeline)
      ? 'cancel'
      : node.retryable && mayUpdate
        ? 'retry'
        : null;
  return {
    id,
    project_id: globalIdNumber(node.project?.id),
    project_path: node.project?.fullPath,
    name: node.name ?? undefined,
    job_name: jobName ?? undefined,
    ref: node.ref ?? '',
    sha: node.sha ?? '',
    source: node.source ?? undefined,
    status: node.status.toLowerCase(),
    web_url: href,
    action: actionFromPermissions ?? (action === 'unschedule' ? null : action),
  };
};

const jobKind = (node: GraphJobNode): GitLabJobDC['kind'] => {
  if (node.kind === 'BRIDGE') return 'trigger';
  if (node.id?.startsWith('gid://gitlab/GenericCommitStatus/'))
    return 'external';
  return 'build';
};

export const normalizeGraphJob = (
  node: GraphJobNode,
  baseUrl: string,
  needs: string[] | undefined,
): GitLabJobDC | undefined => {
  const id = globalIdNumber(node.id);
  if (!id || !node.id || !node.name || !node.stage?.name || !node.status)
    return;
  return {
    id,
    kind: jobKind(node),
    name: node.name,
    stage: node.stage.name,
    status: node.status.toLowerCase(),
    web_url: webUrl(baseUrl, node.webPath),
    retried: node.retried ?? undefined,
    allow_failure: node.allowFailure,
    created_at: node.createdAt,
    started_at: node.startedAt,
    finished_at: node.finishedAt,
    duration: node.duration,
    queued_duration: node.queuedDuration,
    failure_reason: node.failureMessage,
    action:
      node.detailedStatus === undefined
        ? undefined
        : statusAction(node.detailedStatus?.action),
    manual_confirmation:
      node.detailedStatus?.action?.confirmationMessage ?? undefined,
    needs,
    scheduling_type: node.schedulingType ?? undefined,
    downstream_pipeline:
      normalizePipelineRelation(node.downstreamPipeline, baseUrl, node.name) ??
      undefined,
  };
};
