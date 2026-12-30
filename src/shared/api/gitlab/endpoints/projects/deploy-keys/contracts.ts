import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export interface ProjectRef {
  id: number;
  fullPath: string;
}
export interface KeyScope extends ProjectRef {
  connection: GitLabConnection;
}
export interface PublicKey {
  algorithm: string;
  fingerprint: string;
}
export interface DeployKey extends PublicKey {
  id: number;
  title: string;
  write: boolean;
  expires: string | null;
  created: string;
  used: string | null;
}
export interface KeyReport {
  scope: string;
  actor: string;
  keys: DeployKey[];
  branches?: Record<number, string[]>;
}
export type KeyChange =
  | {
      kind: 'add';
      title: string;
      key: string;
      write: boolean;
      expires: string | null;
      fingerprint: string;
    }
  | { kind: 'enable'; source: ProjectRef; previous: DeployKey }
  | { kind: 'edit'; id: number; title: string; write: boolean }
  | { kind: 'remove'; id: number };

export const changed = () => new LocalizedError('deployKeys.changed');
export const denied = () => new LocalizedError('deployKeys.denied');
export const uncertain = () => new LocalizedError('deployKeys.uncertain');
export const invalid = () => new LocalizedError('deployKeys.invalid');
export const duplicate = () => new LocalizedError('deployKeys.duplicate');

export const isId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export const isExpired = (entry: Pick<DeployKey, 'expires'>) =>
  !!entry.expires && Date.parse(entry.expires) <= Date.now();
export const validTitle = (title: string) =>
  typeof title === 'string' &&
  !!title.trim() &&
  title.trim() === title &&
  Array.from(title).length <= 255 &&
  !/-----BEGIN [^-]*PRIVATE KEY|^(?:ssh-|ecdsa-|sk-)[^ ]+\s+AAAA/i.test(
    title,
  ) &&
  !/[\p{Cc}\p{Cf}]/u.test(title);
export const validPath = (value: string) =>
  typeof value === 'string' &&
  /^[\w.-]+(?:\/[\w.-]+)+$/.test(value) &&
  !value.split('/').some((item) => item === '.' || item === '..');
export function pathFor(scope: KeyScope) {
  if (
    !isId(scope.id) ||
    !validPath(scope.fullPath) ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab')
  )
    throw denied();
  return `/projects/${scope.id}/deploy_keys`;
}
export function keyFor({ id, fullPath, connection }: KeyScope) {
  return JSON.stringify([
    connection.id,
    connection.gitlabUrl,
    connection.credentialsRevision,
    id,
    fullPath,
  ]);
}
export function sameKey(a: DeployKey, b?: DeployKey) {
  // last_used_at can legitimately advance while the user reviews permissions.
  return (
    !!b &&
    a.id === b.id &&
    a.title === b.title &&
    a.write === b.write &&
    a.algorithm === b.algorithm &&
    a.created === b.created &&
    a.expires === b.expires &&
    a.fingerprint === b.fingerprint
  );
}
export function needsConfirmation(change: KeyChange, before?: DeployKey) {
  return (
    change.kind === 'remove' ||
    ((change.kind === 'add' || change.kind === 'edit') &&
      change.write &&
      !before?.write)
  );
}
