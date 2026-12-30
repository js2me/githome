import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql } from '../../../client';
import type { GitLabProjectDC } from '../../../data-contracts';
import { idFrom, validId, validPath } from './contracts';

interface Defaults {
  project?: {
    id?: string;
    fullPath?: string;
    defaultMergeRequestTarget?: { id?: string; fullPath?: string } | null;
  };
}

// The REST preference alone does not mean an upstream MR is permitted. A
// private fork of a public project, for example, must still default to itself.
export async function forkDefault(
  connection: GitLabConnection,
  project: GitLabProjectDC,
  signal?: AbortSignal,
) {
  const source = project.forked_from_project;
  if (
    !validId(source?.id) ||
    !validPath(source.path_with_namespace) ||
    source.id === project.id
  )
    return project.id;
  const timeout = AbortSignal.timeout(4000);
  const data = await gitlabGraphql<Defaults>(
    connection,
    `query ProjectDefaultMergeTarget($path:ID!) {
    project(fullPath:$path){ id fullPath defaultMergeRequestTarget { id fullPath } }
  }`,
    { path: project.path_with_namespace },
    signal ? AbortSignal.any([signal, timeout]) : timeout,
  ).catch(() => {
    signal?.throwIfAborted();
    return undefined;
  });
  const subject = data?.project;
  const target = subject?.defaultMergeRequestTarget;
  return idFrom(subject?.id) === project.id &&
    subject?.fullPath === project.path_with_namespace &&
    idFrom(target?.id) === source.id &&
    target?.fullPath === source.path_with_namespace
    ? source.id
    : project.id;
}
