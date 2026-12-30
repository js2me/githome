import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { GitLabProjectDC } from '../../../data-contracts';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import { projectAccess } from '../access-requests';
import { getInvitations, getMembers } from '../members';
import { validDate } from './groups';
import {
  active,
  actorId,
  type Candidate,
  candidate,
  captureAccount,
  changed,
  denied,
  readProject,
  sameCandidate,
  submit,
  uncertain,
  validId,
} from './target';

export async function findProjects(
  connection: GitLabConnection,
  currentId: number,
  term: string,
  signal: AbortSignal,
) {
  if (!term.trim()) return [];
  const projects = await fetchPaginatedItems<GitLabProjectDC>(
    connection,
    '/projects',
    {
      search: term.trim(),
      search_namespaces: true,
      min_access_level: 40,
      active: true,
      simple: true,
    },
    signal,
    undefined,
    'no-store',
  );
  return projects
    .filter((item) => item.id !== currentId && active(item))
    .map(candidate);
}

interface ImportMember {
  key: string;
  name: string;
  level: number;
  originalLevel: number;
  expires: string;
  custom?: number;
}
export interface Preview {
  actor: number;
  from: Candidate;
  to: Candidate;
  access: number;
  members: ImportMember[];
}
export interface ImportResult {
  total?: number;
  failures: { name: string; reason: string }[];
}

async function checkProject(
  connection: GitLabConnection,
  expected: Candidate,
  signal: AbortSignal,
) {
  const project = await readProject(connection, expected.id, signal);
  if (
    !sameCandidate(candidate(project), expected) ||
    !('path_with_namespace' in project)
  )
    throw changed();
  const level = projectAccess(project);
  if (!active(project) || (level !== 40 && level !== 50)) throw denied();
  return level;
}

function expiration(value?: string | null) {
  if (value == null) return '';
  if (typeof value !== 'string' || !validDate(value.slice(0, 10)))
    throw changed();
  return value.slice(0, 10);
}

export async function previewImport(
  connection: GitLabConnection,
  source: Candidate,
  target: Candidate,
  signal: AbortSignal,
): Promise<Preview> {
  const { account, verify } = captureAccount(connection);
  const from = { ...source };
  const to = { ...target };
  if (from.id === to.id || from.path === to.path) throw changed();
  const [actor, access] = await Promise.all([
    actorId(account, signal),
    checkProject(account, to, signal),
    checkProject(account, from, signal),
  ]);
  signal.throwIfAborted();
  const scope = { projectId: from.id };
  const [direct, invitations, existing] = await Promise.all([
    getMembers(account, scope, true, signal),
    getInvitations(account, scope, signal),
    getMembers(account, { projectId: to.id }, true, signal),
  ]);
  signal.throwIfAborted();
  verify();
  // GitLab imports the source project’s direct members, including pending
  // invitations. It skips existing direct users and caps roles at the actor's.
  const present = new Set(existing.map((member) => member.id));
  const members: ImportMember[] = [];
  for (const user of direct) {
    if (present.has(user.id)) continue;
    if (
      !validId(user.id) ||
      typeof user.username !== 'string' ||
      !user.username ||
      !validId(user.access_level) ||
      (user.member_role_id != null && !validId(user.member_role_id))
    )
      throw changed();
    members.push({
      key: `user-${user.id}`,
      name: `@${user.username}`,
      level: Math.min(user.access_level, access),
      originalLevel: user.access_level,
      expires: expiration(user.expires_at),
      custom: user.member_role_id ?? undefined,
    });
  }
  for (const invitation of invitations) {
    if (
      (invitation.id != null && !validId(invitation.id)) ||
      typeof invitation.invite_email !== 'string' ||
      !invitation.invite_email ||
      !validId(invitation.access_level)
    )
      throw changed();
    members.push({
      key: `invite-${invitation.invite_email}-${invitation.id ?? ''}-${invitation.created_at ?? ''}`,
      name: invitation.invite_email,
      level: Math.min(invitation.access_level, access),
      originalLevel: invitation.access_level,
      expires: expiration(invitation.expires_at),
    });
  }
  members.sort((a, b) => a.key.localeCompare(b.key));
  return { actor, from, to, access, members };
}

function result(payload: unknown): ImportResult {
  const response = payload as Record<string, unknown> | null;
  if (response?.status === 'success') return { failures: [] };
  const total = response?.total_members_count;
  const message = response?.message;
  if (
    response?.status !== 'error' ||
    !validId(total) ||
    !message ||
    typeof message !== 'object' ||
    Array.isArray(message)
  )
    throw uncertain();
  const failures = Object.entries(message).map(([name, reason]) => {
    if (!name || typeof reason !== 'string' || !reason) throw uncertain();
    return { name, reason };
  });
  if (!failures.length || failures.length > total) throw uncertain();
  return { total, failures };
}

export async function importTeam(
  connection: GitLabConnection,
  preview: Preview,
  signal: AbortSignal,
): Promise<ImportResult> {
  if (!preview.members.length) throw changed();
  const { account, verify } = captureAccount(connection);
  const confirmed = JSON.stringify(preview);
  const latest = await previewImport(account, preview.from, preview.to, signal);
  verify();
  if (
    confirmed !== JSON.stringify(latest) ||
    confirmed !== JSON.stringify(preview)
  )
    throw changed();
  return result(
    await submit(
      account,
      { projectId: latest.to.id },
      `/import_project_members/${latest.from.id}`,
      {},
      signal,
    ),
  );
}
