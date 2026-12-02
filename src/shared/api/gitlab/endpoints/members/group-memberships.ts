import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql } from '../../client';
import type { GroupMembership } from './contracts';

const query = `query ProjectGroupMemberships($path: ID!, $after: String) {
  project(fullPath: $path) {
    projectMembers(
      relations: [INHERITED, INVITED_GROUPS, SHARED_INTO_ANCESTORS]
      first: 100
      after: $after
    ) {
      nodes {
        __typename
        ... on GroupMember {
          id
          expiresAt
          accessLevel { integerValue }
          group { fullName fullPath }
          user { id name username avatarUrl }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

type MembershipNode = {
  __typename: string;
  id?: string;
  expiresAt?: string | null;
  accessLevel?: { integerValue: number | null } | null;
  group?: GroupMembership['group'];
  user?: {
    id: string;
    name: string;
    username: string;
    avatarUrl?: string;
  } | null;
};
type Response = {
  project: {
    projectMembers: {
      nodes: (MembershipNode | null)[];
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    } | null;
  } | null;
};

const toGroupMembership = (
  node: MembershipNode | null,
): GroupMembership | null => {
  if (node?.__typename !== 'GroupMember' || !node.id || !node.user) return null;
  const userId = Number(
    /^gid:\/\/gitlab\/User\/(\d+)$/.exec(node.user.id)?.[1],
  );
  const level = node.accessLevel?.integerValue;
  if (!Number.isSafeInteger(userId) || level == null) return null;
  return {
    id: node.id,
    group: node.group ?? null,
    member: {
      id: userId,
      name: node.user.name,
      username: node.user.username,
      avatar_url: node.user.avatarUrl,
      access_level: level,
      expires_at: node.expiresAt,
    },
  };
};

export async function getGroupMemberships(
  connection: GitLabConnection,
  path: string,
  signal: AbortSignal,
) {
  const memberships = new Map<string, GroupMembership>();
  const cursors = new Set<string>();
  let after: string | null = null;
  for (;;) {
    signal.throwIfAborted();
    const response: Response = await gitlabGraphql(
      connection,
      query,
      { path, after },
      signal,
    );
    const page = response.project?.projectMembers;
    if (!page) return [];
    for (const raw of page.nodes) {
      const entry = toGroupMembership(raw);
      if (entry) memberships.set(entry.id, entry);
    }
    if (!page.pageInfo.hasNextPage) return [...memberships.values()];
    after = page.pageInfo.endCursor;
    if (!after || cursors.has(after)) return [];
    cursors.add(after);
  }
}
