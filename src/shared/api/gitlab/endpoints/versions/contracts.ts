import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export interface RepositoryTag {
  name: string;
  message: string | null;
  protected: boolean;
  created_at?: string | null;
  target?: string;
  commit: { id?: string; short_id: string; authored_date?: string };
  release?: { tag_name: string; description: string | null } | null;
}

export const assetTypes = ['other', 'package', 'image', 'runbook'] as const;
export type AssetType = (typeof assetTypes)[number];
export interface ReleaseAsset {
  id: number;
  name: string;
  url: string;
  direct_asset_url?: string | null;
  link_type: AssetType;
}
export interface RepositoryRelease {
  tag_name: string;
  name: string | null;
  description: string | null;
  released_at: string;
  created_at?: string;
  author?: { id: number };
  milestones?: { id: number; title: string }[];
  commit?: { id: string };
  assets?: {
    links: ReleaseAsset[];
    sources?: { format: string; url: string }[];
  };
}
export interface Scope {
  connection: GitLabConnection;
  projectId: number;
  projectPath: string;
  name: string;
}
export interface Snapshot {
  projectId: number;
  projectPath: string;
  tag: RepositoryTag;
  release: RepositoryRelease | null;
  level: number;
  actor: number;
  allowed: boolean;
}
export interface ReleaseFields {
  name: string;
  description: string;
  released_at?: string;
}
export interface AssetFields {
  name: string;
  url: string;
  link_type: AssetType;
  direct_asset_path?: string;
}
export type Operation =
  | { kind: 'create' | 'edit'; fields: ReleaseFields }
  | { kind: 'removeRelease'; confirmation: string }
  | { kind: 'removeTag'; confirmation: string }
  | { kind: 'addAsset'; fields: AssetFields }
  | { kind: 'editAsset'; id: number; fields: AssetFields }
  | { kind: 'removeAsset'; id: number; confirmation: string };

export const changed = () => new LocalizedError('versionActions.changed');
export const denied = () => new LocalizedError('versionActions.denied');
export const uncertain = () => new LocalizedError('versionActions.uncertain');
export const validId = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
export const sha = (n: unknown): n is string =>
  typeof n === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(n);

export function validTagName(name: string) {
  return !(
    typeof name !== 'string' ||
    !name
      .split('/')
      .every(
        (part) => !!part && !part.startsWith('.') && !part.endsWith('.lock'),
      ) ||
    name.endsWith('.') ||
    name.includes('..') ||
    name.includes('@{') ||
    /[\s~^:?*[\]\\]/.test(name) ||
    Array.from(name).some(
      (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
    )
  );
}
export function paths(scope: Scope) {
  const { projectId, name } = scope;
  if (
    !validId(projectId) ||
    !scope.projectPath ||
    !validTagName(name) ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab')
  )
    throw changed();
  const root = `/projects/${projectId}`;
  const tag = encodeURIComponent(name);
  const tags = `${root}/repository/tags`;
  const releases = `${root}/releases`;
  const release = `${releases}/${tag}`;
  return {
    root,
    tags,
    releases,
    tag: `${tags}/${tag}`,
    release,
    links: `${release}/assets/links`,
  };
}
export function capture(scope: Scope) {
  const copy = { ...scope, connection: { ...scope.connection } };
  const { connection } = copy;
  return {
    copy,
    verify() {
      if (
        copy.name !== scope.name ||
        copy.projectId !== scope.projectId ||
        copy.projectPath !== scope.projectPath ||
        connection.id !== scope.connection.id ||
        connection.provider !== scope.connection.provider ||
        connection.credentialsRevision !==
          scope.connection.credentialsRevision ||
        connection.gitToken !== scope.connection.gitToken ||
        connection.gitlabUrl !== scope.connection.gitlabUrl
      )
        throw changed();
    },
  };
}
