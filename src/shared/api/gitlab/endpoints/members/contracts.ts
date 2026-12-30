import type { GitLabUserDC } from '../../data-contracts';

export const assignableRoles = [10, 15, 20, 25, 30, 40, 50];

export interface AccessRequest extends GitLabUserDC {
  requested_at: string;
  state: string;
  locked?: boolean;
}

export interface ProjectMember extends GitLabUserDC {
  access_level: number;
  expires_at?: string | null;
  web_url?: string;
  member_role_id?: number | null;
}

export interface ProjectInvitation {
  id?: number;
  created_at?: string;
  invite_email: string;
  access_level: number;
  expires_at?: string | null;
}

export interface MemberAccess {
  access_level: number;
  expires_at: string | null;
}

export type InviteTarget = { user_id: number } | { email: string };

export interface GroupMembership {
  id: string;
  member: ProjectMember;
  group: { fullName: string; fullPath: string } | null;
}
