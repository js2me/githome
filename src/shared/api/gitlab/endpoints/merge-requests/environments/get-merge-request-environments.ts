import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { parseEnvironmentLocation } from '@/shared/lib/gitlab/links/environments/environment';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import {
  buildMergeRequestWebPath,
  fetchGitlabWebJson,
  gitlabPost,
} from '../../../client';
import {
  environmentActionTarget,
  httpLink,
  localGitlabPath,
} from './environment-links';
import { getRestEnvironments } from './rest-environments';
import type {
  EnvironmentPipeline,
  EnvironmentTarget,
  NativeEnvironment,
  PipelineEnvironment,
} from './types';

export const getMergeRequestEnvironments = async (
  connection: GitLabConnection,
  context: {
    mrProjectPath: string;
    iid: number;
    merged: boolean;
    pipeline: EnvironmentPipeline;
  },
  signal?: AbortSignal,
): Promise<PipelineEnvironment[]> => {
  const base = normalizeGitlabBaseUrl(connection.gitlabUrl);
  try {
    const encodedPath = context.mrProjectPath
      .split('/')
      .map(encodeURIComponent)
      .join('/');
    const items = await fetchGitlabWebJson<NativeEnvironment[]>(
      connection,
      buildMergeRequestWebPath(
        encodedPath,
        context.iid,
        'ci_environments_status',
      ),
      {
        signal,
        query: context.merged
          ? { environment_target: 'merge_commit' }
          : undefined,
      },
    );
    if (Array.isArray(items)) {
      const environments = items
        .filter((item) => item?.id && item.name)
        .map((item) => {
          const url =
            localGitlabPath(base, item.url) && httpLink(item.url, base);
          const href =
            url && parseEnvironmentLocation(url)?.id === item.id
              ? url
              : `${base}/${encodedPath}/-/environments/${item.id}`;
          return {
            id: item.id,
            name: item.name,
            status: item.status,
            deployedAt: item.deployed_at,
            href,
            appUrl:
              item.environment_available === false
                ? undefined
                : httpLink(item.external_url, base),
            deploy: environmentActionTarget(
              base,
              item.details?.playable_build?.play_path ??
                item.details?.playable_job?.play_path,
              'play',
            ),
            stop:
              item.environment_available === false
                ? undefined
                : environmentActionTarget(base, item.stop_url, 'stop'),
          };
        });
      if (environments.length) return environments;
    }
  } catch {
    signal?.throwIfAborted();
    // Private GitLab instances may require a web session for the native widget.
  }
  return getRestEnvironments(connection, context.pipeline, signal);
};

export const runEnvironmentAction = (
  connection: GitLabConnection,
  action: 'deploy' | 'stop',
  { project, id }: EnvironmentTarget,
  signal?: AbortSignal,
) =>
  gitlabPost(
    connection,
    `/projects/${encodeURIComponent(project)}/${action === 'deploy' ? `jobs/${id}/play` : `environments/${id}/stop`}`,
    {},
    signal,
  );
