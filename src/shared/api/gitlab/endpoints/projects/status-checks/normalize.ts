import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { positive } from '../../merge-requests/approval-rules/contracts';
import { branches } from '../approvals/rules';
import {
  type CheckReport,
  type CheckScope,
  changed,
  type Destination,
  invalid,
  type Proposal,
  type Service,
  type ServiceInput,
  same,
  type Target,
} from './contracts';

const known = new Set([
  'id',
  'name',
  'project_id',
  'external_url',
  'hmac',
  'protected_branches',
  'created_at',
  'updated_at',
]);
export function validName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    !!value.trim() &&
    value === value.trim() &&
    !/[\r\n\0]/.test(value)
  );
}
export function parseAddress(address: string) {
  if (!/^https?:\/\/[^/\s]/i.test(address) || /[\s\\]/.test(address)) return;
  const parsed = URL.parse(address);
  if (!parsed?.hostname || !['http:', 'https:'].includes(parsed.protocol))
    return;
  return parsed;
}
export function inputAddress(address: string) {
  const parsed = parseAddress(address);
  if (!parsed || parsed.username || parsed.password || /[?#]/.test(address))
    return;
  return parsed;
}
export async function destination(address: string): Promise<Destination> {
  const parsed = parseAddress(address);
  if (!parsed) throw invalid();
  // Compare the full destination on re-read, including any hidden path or query.
  // Store only the origin and revision in the dialog's observable state.
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(parsed.href),
  );
  const revision = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return {
    origin: parsed.origin,
    secure: parsed.protocol === 'https:',
    revision,
  };
}
function refs(raw: unknown, projectId?: number) {
  if (
    !Array.isArray(raw) ||
    raw.some(
      (branch) => branch?.project_id != null && branch.project_id !== projectId,
    )
  )
    throw changed();
  return branches(raw).map(({ id, name }) => ({ id, name }));
}
export async function parseService(
  scope: CheckScope,
  raw: unknown,
): Promise<Service> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
  const row = raw as Record<string, unknown>;
  if (
    !positive(row.id) ||
    row.project_id !== scope.id ||
    !validName(row.name) ||
    typeof row.external_url !== 'string'
  )
    throw changed();
  const hmac = typeof row.hmac === 'boolean' ? row.hmac : undefined;
  return {
    id: row.id,
    name: row.name,
    endpoint: await destination(row.external_url),
    hmac,
    branches: refs(row.protected_branches, scope.id),
    editable:
      hmac !== undefined && Object.keys(row).every((key) => known.has(key)),
  };
}
export function hasTargets(report: CheckReport, targets: Target[]) {
  return targets.every((target) =>
    report.branches?.some(
      (item) => target.id === item.id && target.name === item.name,
    ),
  );
}
export function sameTargets(a: Target[], b: Target[]) {
  return (
    a.length === b.length &&
    a.every(
      (item, index) => item.id === b[index].id && item.name === b[index].name,
    )
  );
}
export interface Edit {
  id?: number;
  name: string;
  replace: boolean;
  branches: Target[];
  hmac: boolean;
}
export async function propose(
  report: CheckReport,
  edit: Edit,
  input: ServiceInput,
): Promise<Proposal> {
  const initial =
    edit.id === undefined
      ? undefined
      : report.services.find((item) => item.id === edit.id);
  if (edit.id !== undefined && !initial?.editable) throw changed();
  if (
    !validName(edit.name) ||
    typeof edit.replace !== 'boolean' ||
    typeof edit.hmac !== 'boolean'
  )
    throw invalid();
  if (!initial && !edit.replace) throw invalid();
  if (
    initial &&
    (!hasTargets(report, initial.branches) || initial.hmac !== edit.hmac)
  )
    throw changed();
  if (
    input.secret &&
    (initial || !input.secret.trim() || /[\r\n\0]/.test(input.secret))
  )
    throw invalid();
  if (!initial && edit.hmac !== !!input.secret) throw invalid();
  if (edit.replace ? !inputAddress(input.address) : !!input.address)
    throw new LocalizedError('statusServices.badAddress');
  const endpoint =
    initial && !edit.replace
      ? initial.endpoint
      : await destination(input.address);
  const targets = refs(edit.branches);
  if (!hasTargets(report, targets)) throw changed();
  if (
    report.services.some(
      (item) =>
        item !== initial &&
        (item.name === edit.name || same(item.endpoint, endpoint)),
    )
  )
    throw new LocalizedError('statusServices.duplicate');
  if (
    initial &&
    initial.name === edit.name &&
    same(initial.endpoint, endpoint) &&
    sameTargets(initial.branches, targets)
  )
    throw new LocalizedError('statusServices.noChange');
  return {
    id: initial?.id,
    name: edit.name,
    endpoint,
    hmac: edit.hmac,
    branches: targets,
    replace: edit.replace,
  };
}
