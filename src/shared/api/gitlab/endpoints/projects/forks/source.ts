import { gitlabGraphql } from '../../../client';
import {
  canLink,
  changed,
  denied,
  type ForkReport,
  type ForkScope,
  idFrom,
  type LinkSource,
  scopeKey,
  validPath,
} from './contracts';

interface SourceData {
  currentUser?: { id?: string };
  project?: {
    id?: string;
    fullPath?: string;
    visibility?: string;
    archived?: boolean;
    markedForDeletion?: boolean;
    userPermissions?: { forkProject?: boolean };
    forkTargets?: {
      nodes?: { fullPath: string }[];
      pageInfo?: { endCursor?: string; hasNextPage?: boolean };
    };
  };
}

const candidateQuery = `query ForkLinkSource($path:ID!, $namespace:String!, $after:String, $admin:Boolean!) {
  currentUser {id}
  project(fullPath:$path){
    id fullPath visibility archived markedForDeletion userPermissions { forkProject }
    forkTargets(first:100,search:$namespace,after:$after) @skip(if:$admin) {
      nodes { fullPath } pageInfo { hasNextPage endCursor }
    }
  }
}`;

// GitLab accepts only a destination namespace in the candidate's forkTargets.
// link_forked_project itself has no GraphQL field; the REST service enforces it.
export async function checkSource(
  scope: ForkScope,
  report: ForkReport,
  path: string,
  signal: AbortSignal,
): Promise<LinkSource> {
  if (
    !canLink(report) ||
    report.key !== scopeKey(scope) ||
    !validPath(path) ||
    scope.fullPath === path
  )
    throw denied();
  const namespace = scope.fullPath.slice(0, scope.fullPath.lastIndexOf('/'));
  const cursors = new Set<string>();
  let after: string | undefined;
  let id: number | undefined;
  do {
    signal.throwIfAborted();
    const data: SourceData = await gitlabGraphql<SourceData>(
      scope.connection,
      candidateQuery,
      { path, namespace, after, admin: report.administrator },
      signal,
    );
    const project = data?.project;
    const current = idFrom(project?.id);
    const visibility = project?.visibility;
    if (
      data?.currentUser?.id !== report.actor ||
      !project ||
      project.fullPath !== path ||
      !current ||
      current === scope.id ||
      (id && current !== id)
    )
      throw changed();
    id = current;
    if (
      project.archived !== false ||
      project.markedForDeletion !== false ||
      project.userPermissions?.forkProject !== true ||
      (visibility !== 'internal' &&
        visibility !== 'private' &&
        visibility !== 'public')
    )
      throw denied();
    const options = project.forkTargets;
    if (
      report.administrator ||
      options?.nodes?.some((item) => item?.fullPath === namespace)
    )
      return { id, fullPath: path, visibility };
    if (!options?.pageInfo?.hasNextPage) throw denied();
    after = options.pageInfo.endCursor;
    if (!after || !options.nodes?.length || cursors.has(after)) throw changed();
    cursors.add(after);
  } while (after);
  throw denied();
}
