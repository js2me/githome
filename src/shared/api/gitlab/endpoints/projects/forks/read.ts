import { gitlabFetch, gitlabGraphql } from '../../../client';
import type { GitLabProjectDC } from '../../../data-contracts';
import { checkBranch } from '../../protection/rules';
import {
  type Comparison,
  changed,
  denied,
  type ForkReport,
  type ForkScope,
  idFrom,
  isCount,
  type ProjectRef,
  ready,
  scopeKey,
  validBranch,
  validId,
  validPath,
} from './contracts';

interface Project extends GitLabProjectDC {
  import_status?: string;
  forks_count?: number;
  mr_default_target_self?: boolean;
}
interface ProjectData {
  id?: string;
  fullPath?: string;
  archived?: boolean;
  markedForDeletion?: boolean;
  repository?: { rootRef?: string | null } | null;
}
interface StatusResponse {
  currentUser?: { id?: string };
  project?: ProjectData & {
    isForked?: boolean;
    maxAccessLevel?: { integerValue?: number };
    userPermissions?: {
      pushCode?: boolean;
      removeForkProject?: boolean;
      adminProject?: boolean;
      adminAllResources?: boolean;
    };
    forkedFrom?: ProjectData | null;
    mergeRequestsDefaultTargetSelf?: boolean | null;
    defaultMergeRequestTarget?: ProjectData | null;
    forkDetails?: Partial<
      Pick<Comparison, 'ahead' | 'behind' | 'isSyncing' | 'hasConflicts'>
    > | null;
  };
}
const statusQuery = `query ProjectForkStatus($path: ID!, $branch: String) {
  currentUser { id }
  project(fullPath:$path) {
    id fullPath archived markedForDeletion isForked
    maxAccessLevel { integerValue }
    userPermissions { pushCode removeForkProject adminProject adminAllResources }
    forkedFrom { id fullPath archived markedForDeletion repository { rootRef } }
    mergeRequestsDefaultTargetSelf defaultMergeRequestTarget { id }
    forkDetails(ref:$branch) { ahead behind isSyncing hasConflicts }
  }
}`;

export async function readProject(scope: ForkScope, signal: AbortSignal) {
  if (!validId(scope.id) || !validPath(scope.fullPath)) throw changed();
  const response = await gitlabFetch(
    scope.connection,
    `/projects/${scope.id}`,
    signal,
    { cache: 'no-store', redirect: 'error' },
  );
  const data: Project = await response.json();
  if (data?.id !== scope.id || data.path_with_namespace !== scope.fullPath)
    throw changed();
  const date = response.headers.get('Date');
  return {
    data,
    date:
      date && Number.isFinite(Date.parse(date))
        ? new Date(date).toUTCString()
        : undefined,
  };
}
type Subject = NonNullable<StatusResponse['project']>;
function sourceProject(
  data: Project,
  project: Subject,
): ProjectRef | undefined {
  const upstream = data.forked_from_project;
  if (!project.isForked) {
    if (
      upstream ||
      project.forkedFrom ||
      typeof data.mr_default_target_self === 'boolean'
    )
      throw changed();
    return;
  }
  if (!upstream && !project.forkedFrom) return;
  if (
    !validId(upstream?.id) ||
    !validPath(upstream?.path_with_namespace) ||
    upstream.id === data.id ||
    upstream.path_with_namespace === data.path_with_namespace ||
    idFrom(project.forkedFrom?.id) !== upstream.id ||
    project.forkedFrom?.fullPath !== upstream.path_with_namespace
  )
    throw changed();
  return { id: upstream.id, fullPath: upstream.path_with_namespace };
}
const sha = (v?: string) => !!v && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(v);

async function compare(
  scope: ForkScope,
  report: ForkReport,
  data: Project,
  subject: Subject,
  signal: AbortSignal,
): Promise<Comparison | undefined> {
  const { source, branch } = report;
  const details = subject.forkDetails;
  const from = subject.forkedFrom;
  const name = from?.repository?.rootRef;
  if (
    !source ||
    !validBranch(branch) ||
    !validBranch(name) ||
    from?.archived !== false ||
    from.markedForDeletion !== false ||
    name !== data.forked_from_project?.default_branch ||
    !isCount(details?.ahead) ||
    !isCount(details?.behind) ||
    typeof details.isSyncing !== 'boolean' ||
    typeof details.hasConflicts !== 'boolean'
  )
    return;
  const { connection } = scope;
  const [head, base] = await Promise.all([
    checkBranch({ connection, projectId: scope.id }, branch, signal),
    checkBranch({ connection, projectId: source.id }, name, signal),
  ]);
  const sourceSha = base?.commit?.id;
  const targetSha = head?.commit?.id;
  if (
    head?.name !== branch ||
    base?.name !== name ||
    !base.default ||
    typeof head.protected !== 'boolean' ||
    !sourceSha ||
    !targetSha ||
    !sha(sourceSha) ||
    !sha(targetSha) ||
    (sourceSha === targetSha) !== (details.ahead === 0 && details.behind === 0)
  )
    throw changed();
  return {
    sourceBranch: name,
    sourceSha,
    targetSha,
    protected: head.protected,
    canPush:
      subject.userPermissions?.pushCode === true && head.can_push === true,
    ahead: details.ahead,
    behind: details.behind,
    isSyncing: details.isSyncing,
    hasConflicts: details.hasConflicts,
  };
}

export async function readFork(
  scope: ForkScope,
  selection: string | undefined,
  signal: AbortSignal,
) {
  const { data, date } = await readProject(scope, signal);
  const branch = selection ?? data.default_branch ?? undefined;
  if (branch != null && !validBranch(branch)) throw changed();
  const reply = await gitlabGraphql<StatusResponse>(
    scope.connection,
    statusQuery,
    { path: scope.fullPath, branch },
    signal,
  );
  signal.throwIfAborted();
  const actor = reply?.currentUser?.id;
  const project = reply?.project;
  if (!actor || !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) || !project)
    throw denied();
  if (
    idFrom(project.id) !== scope.id ||
    project.fullPath !== scope.fullPath ||
    typeof project.isForked !== 'boolean'
  )
    throw changed();
  const source = sourceProject(data, project);
  const status =
    typeof data.import_status === 'string' ? data.import_status : '';
  const access = project.userPermissions;
  const report: ForkReport = {
    key: scopeKey(scope),
    actor,
    status,
    active:
      project.archived === false &&
      project.markedForDeletion === false &&
      data.archived === false &&
      !data.marked_for_deletion_at &&
      !data.marked_for_deletion_on &&
      ready(status),
    owner: project.maxAccessLevel?.integerValue === 50,
    administrator: access?.adminAllResources === true,
    manage: access?.adminProject === true,
    remove:
      access?.removeForkProject === true &&
      project.forkDetails?.isSyncing === false,
    forked: project.isForked,
    source,
    branch,
    count: isCount(data.forks_count) ? data.forks_count : undefined,
    targetSelf:
      project.mergeRequestsDefaultTargetSelf === data.mr_default_target_self
        ? data.mr_default_target_self
        : undefined,
    effectiveTargetId: idFrom(project.defaultMergeRequestTarget?.id),
  };
  if (source && ready(status))
    report.comparison = await compare(
      scope,
      report,
      data,
      project,
      signal,
    ).catch((error) => {
      signal.throwIfAborted();
      // The repository and its upstream may grant different read-code access.
      // Keep the relationship visible but disable sync on an incomplete pair.
      if (error?.key === 'forks.changed') throw error;
      return undefined;
    });
  return { report, date };
}
