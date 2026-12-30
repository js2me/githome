import { fetchGitlabJson, GitLabApiError, gitlabGraphql } from '../../client';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import type { Scope } from './rules';

export interface ProtectionFeatures {
  owners?: boolean;
  unprotect?: boolean;
  members?: boolean;
}

interface FeatureResult {
  project?: Partial<
    Record<keyof ProtectionFeatures, { available: boolean }>
  > | null;
}

export async function protectionFeatures(
  { connection }: Scope,
  project: string,
  signal: AbortSignal,
): Promise<ProtectionFeatures> {
  try {
    const result = await gitlabGraphql<FeatureResult>(
      connection,
      `query BranchProtectionFeatures($project: ID!) {
        project(fullPath: $project) {
          owners: licensedFeatureAvailability(feature: CODE_OWNER_APPROVAL_REQUIRED) { available }
          unprotect: licensedFeatureAvailability(feature: UNPROTECTION_RESTRICTIONS) { available }
          members: licensedFeatureAvailability(feature: PROTECTED_REFS_FOR_USERS) { available }
        }
      }`,
      { project },
      signal,
    );
    const features = result?.project;
    return {
      owners: features?.owners?.available,
      unprotect: features?.unprotect?.available,
      members: features?.members?.available,
    };
  } catch {
    signal.throwIfAborted();
    // Community Edition and older versions don't expose this query.
    return {};
  }
}

export interface PushKey {
  id: number;
  title: string;
}

export async function listPushKeys(
  { connection, projectId }: Scope,
  signal: AbortSignal,
): Promise<PushKey[]> {
  const rows = await fetchPaginatedItems<
    PushKey & {
      can_push: boolean;
      expires_at?: string | null;
      usage_type?: string;
    }
  >(
    connection,
    `/projects/${projectId}/deploy_keys`,
    {},
    signal,
    undefined,
    'no-store',
  );
  // Never return a key, its fingerprint, or unrelated SSH metadata to the UI.
  return rows.flatMap(({ id, title, can_push, expires_at, usage_type }) =>
    Number.isSafeInteger(id) &&
    id > 0 &&
    can_push === true &&
    (expires_at == null || Date.parse(expires_at) > Date.now()) &&
    usage_type !== 'signing'
      ? [{ id, title: typeof title === 'string' ? title.trim() : '' }]
      : [],
  );
}

export async function directGroupMember(
  { connection }: Scope,
  group: number,
  user: number,
  signal: AbortSignal,
) {
  try {
    const result = await fetchGitlabJson<{
      id: number;
      access_level: number;
      state?: string;
    }>(connection, `/groups/${group}/members/${user}`, {
      signal,
      cache: 'no-store',
    });
    return (
      result.id === user &&
      result.access_level >= 30 &&
      (!result.state || result.state === 'active')
    );
  } catch (error) {
    if (error instanceof GitLabApiError && [403, 404].includes(error.status))
      return false;
    throw error;
  }
}
