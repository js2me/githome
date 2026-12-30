import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { positive } from '../../merge-requests/approval-rules/contracts';
import type { Branch } from '../approvals/rules';

export interface CheckScope {
  connection: GitLabConnection;
  id: number;
  fullPath: string;
}
export interface CheckAccess {
  key: string;
  actor: string;
  admin: boolean;
  level: number;
}
export interface Destination {
  origin: string;
  secure: boolean;
  revision: string;
}
export type Target = Pick<Branch, 'id' | 'name'>;
export interface Service {
  id: number;
  name: string;
  endpoint: Destination;
  hmac?: boolean;
  branches: Target[];
  editable: boolean;
}
export interface CheckReport {
  access: CheckAccess;
  services: Service[];
  branches?: Branch[];
}
export interface Proposal {
  id?: number;
  name: string;
  endpoint: Destination;
  hmac: boolean;
  branches: Target[];
  replace: boolean;
}
export type CheckChange =
  | { type: 'delete'; id: number; confirmation: string }
  | {
      type: 'save';
      proposal: Proposal;
      input: ServiceInput;
      confirmed: boolean;
      allowHttp: boolean;
    };

// User-entered endpoint paths and HMAC keys must not become observable,
// serialized, rendered in a confirmation, or restored from server responses.
export class ServiceInput {
  #address: string;
  #secret: string;
  constructor(address: string, secret: string) {
    this.#address = address;
    this.#secret = secret;
  }
  get address() {
    return this.#address;
  }
  get secret() {
    return this.#secret;
  }
  clear() {
    this.#address = '';
    this.#secret = '';
  }
}

export const denied = () => new LocalizedError('statusServices.denied');
export const changed = () => new LocalizedError('statusServices.changed');
export const uncertain = () => new LocalizedError('statusServices.uncertain');
export const invalid = () => new LocalizedError('statusServices.invalid');
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function basePath(scope: CheckScope) {
  if (
    !positive(scope.id) ||
    !scope.fullPath ||
    (scope.connection.provider && scope.connection.provider !== 'gitlab')
  )
    throw denied();
  return `/projects/${scope.id}/external_status_checks`;
}
export function keyFor(scope: CheckScope) {
  const { connection } = scope;
  return JSON.stringify([
    connection.id,
    connection.gitlabUrl,
    connection.credentialsRevision,
    basePath(scope),
    scope.fullPath,
  ]);
}
