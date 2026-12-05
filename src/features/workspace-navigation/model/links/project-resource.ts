import type {
  EnvironmentActor,
  EnvironmentJob,
} from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';
import { matchGitlabProject } from '@/shared/lib/gitlab/links/project';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import { userProfileHref } from '@/shared/lib/navigation/user-profile';
import type { Workspace } from '../workspace';

export const isResourceId = (value: number | undefined): value is number =>
  Number.isSafeInteger(value) && (value ?? 0) > 0;

export type ProjectResource =
  | 'job'
  | 'commit'
  | 'user'
  | 'deployment'
  | 'pipeline';
type Scope = {
  projectId: number;
  projectPath: string;
  connection: { id: string; gitlabUrl: string };
};

export function projectResourceLinks(workspace: Workspace, scope: Scope) {
  const account = accountQuery(scope.connection.id);
  const base = normalizeGitlabBaseUrl(scope.connection.gitlabUrl);
  const { projectId } = scope;
  const options = { mergeQuery: false };

  const resourceProjectPath = (
    url: string | undefined,
    type: 'jobs' | 'pipelines' | 'commit',
  ) => {
    const href = httpLink(url, base);
    const parsed = href && parseWebUrl(href);
    if (!parsed) return;
    const match = new RegExp(`^(/.+?)/(?:-/)?${type}/[^/]+/?$`).exec(
      parsed.pathname,
    );
    if (!match) return;
    const project = matchGitlabProject(
      { origin: parsed.origin, path: match[1] },
      base,
    )?.projectPath;
    if (project !== scope.projectPath) return project;
  };

  const resource = (
    type: ProjectResource,
    value: string | number,
    query: Record<string, string | undefined> = {},
  ) =>
    workspace.routes.projectResource.createUrl(
      { projectId, resource: type, value },
      { ...account, ...query },
      options,
    );

  return {
    commit(sha?: string, url?: string) {
      return sha && /^[a-f0-9]{7,64}$/i.test(sha)
        ? resource('commit', sha, {
            remote: resourceProjectPath(url, 'commit'),
          })
        : undefined;
    },
    commitFiles(sha?: string, url?: string) {
      if (!sha) return undefined;
      const remote = resourceProjectPath(url, 'commit');
      return remote && /^[a-f0-9]{7,64}$/i.test(sha)
        ? resource('commit', sha, { remote, view: 'files' })
        : gitlabCommitFilesHref(projectId, scope.connection.id, sha);
    },
    branch(ref?: string) {
      return ref
        ? workspace.routes.files.createUrl(
            { projectId },
            { ...account, branch: ref },
            options,
          )
        : undefined;
    },
    job(job?: EnvironmentJob | null) {
      if (!job) return;
      const candidate = job.web_path ?? job.web_url ?? job.build_path;
      const url = httpLink(candidate, base);
      const parsed = url && parseWebUrl(url);
      const id =
        job.id ??
        (parsed && new URL(base).origin === parsed.origin
          ? Number(
              /\/(?:jobs|builds)\/([1-9]\d*)\/?$/.exec(parsed.pathname)?.[1],
            )
          : undefined);
      if (isResourceId(id))
        return resource('job', id, {
          remote: resourceProjectPath(candidate, 'jobs'),
        });
    },
    user(actor?: EnvironmentActor | null) {
      return userProfileHref(scope.connection.id, actor);
    },
    deployment(id: number, environmentId?: number) {
      if (isResourceId(id))
        return resource('deployment', id, {
          environment: environmentId ? String(environmentId) : undefined,
        });
    },
    pipeline(
      pipeline?: { id: number; project_id?: number; web_url?: string } | null,
    ) {
      if (!pipeline || !isResourceId(pipeline.id)) return;
      const remote = resourceProjectPath(pipeline.web_url, 'pipelines');
      if (!pipeline.project_id && remote)
        return resource('pipeline', pipeline.id, { remote });
      return workspace.routes.pipelines.createUrl(
        { projectId: pipeline.project_id ?? projectId },
        { ...account, pipeline: String(pipeline.id) },
        options,
      );
    },
  };
}
