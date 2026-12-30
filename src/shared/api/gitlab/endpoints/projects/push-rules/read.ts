import {
  buildGitlabRequestHeaders,
  GitLabGraphqlError,
  gitlabGraphql,
  resolveGitlabRequestUrl,
} from '../../../client';
import {
  type Access,
  changed,
  denied,
  keyFor,
  type PushReport,
  type PushScope,
  parseRule,
  pathFor,
  restricted,
} from './rules';

interface Feature {
  available?: boolean;
}
interface License {
  fullPath?: string;
  push?: Feature;
  commit_committer_check?: Feature;
  commit_committer_name_check?: Feature;
  reject_unsigned_commits?: Feature;
  reject_non_dco_commits?: Feature;
}
interface Permissions {
  currentUser?: { id?: string };
  license?: License;
  subject?: License & {
    id?: string;
    archived?: boolean;
    markedForDeletion?: boolean;
    maxAccessLevel?: { integerValue?: number };
    userPermissions?: { read?: boolean; adminAllResources?: boolean };
  };
}
const features = `
  push:licensedFeatureAvailability(feature:PUSH_RULES){available}
  ${restricted.map((name) => `${name}:licensedFeatureAvailability(feature:${name.toUpperCase()}){available}`).join('\n')}
`;
function query(group: boolean) {
  return `query PushRulesAccess($path:ID!){
  currentUser { id }
  subject:${group ? 'group' : 'project'}(fullPath:$path) {
    id fullPath archived markedForDeletion maxAccessLevel{ integerValue }
    userPermissions{ read:${group ? 'readGroup' : 'readProject'} adminAllResources }
    ${group ? '' : features}
  }
  ${group ? `license:namespace(fullPath:$path){fullPath ${features}}` : ''}
 }`;
}

async function readAccess(
  scope: PushScope,
  signal: AbortSignal,
): Promise<Access> {
  const key = keyFor(scope);
  const group = scope.kind === 'groups';
  const data = await gitlabGraphql<Permissions>(
    scope.connection,
    query(group),
    { path: scope.fullPath },
    signal,
  ).catch((error) => {
    if (error instanceof GitLabGraphqlError) throw denied();
    throw error;
  });
  const actor = data?.currentUser?.id;
  const subject = data?.subject;
  const license = group ? data?.license : subject;
  if (
    !actor ||
    !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) ||
    !subject ||
    license?.push?.available !== true ||
    subject.userPermissions?.read !== true
  )
    throw denied();
  if (
    subject.id !== `gid://gitlab/${group ? 'Group' : 'Project'}/${scope.id}` ||
    subject.fullPath !== scope.fullPath ||
    license.fullPath !== scope.fullPath
  )
    throw changed();
  const admin = subject.userPermissions.adminAllResources === true;
  const level = subject.maxAccessLevel?.integerValue ?? 0;
  // Group maintainers can manage push rules even without changeGroup.
  // The REST endpoint still enforces create/update/delete_push_rule per token.
  if (
    (!admin && level !== 40 && level !== 50) ||
    subject.archived !== false ||
    subject.markedForDeletion !== false
  )
    throw denied();
  return {
    key,
    actor,
    admin,
    level,
    extra: restricted.filter((key) => license[key]?.available === true),
  };
}
export async function readPushRules(
  scope: PushScope,
  signal: AbortSignal,
): Promise<{ report: PushReport; date?: string }> {
  signal.throwIfAborted();
  const access = await readAccess(scope, signal);
  signal.throwIfAborted();
  const { connection } = scope;
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${pathFor(scope)}`),
    {
      signal,
      redirect: 'error',
      cache: 'no-store',
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
      }),
    },
  );
  if (response.status === 404 && scope.kind === 'groups') {
    const payload = await response.json().catch(() => null);
    // Only a verified maintainer with PUSH_RULES sees the create option.
    // Never turn a generic group lookup failure into a writable blank rule.
    if (payload?.message === '404 Not Found') return { report: { access } };
  }
  if ([401, 403, 404].includes(response.status)) throw denied();
  if (response.status !== 200) throw new Error('Invalid push rules response');
  const rule = parseRule(scope, await response.json());
  const date = response.headers.get('Date');
  return {
    report: { access, rule },
    date:
      date && Number.isFinite(Date.parse(date))
        ? new Date(date).toUTCString()
        : undefined,
  };
}
