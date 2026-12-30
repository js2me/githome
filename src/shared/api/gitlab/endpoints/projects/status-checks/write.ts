import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../../client';
import {
  basePath,
  type CheckChange,
  type CheckReport,
  type CheckScope,
  changed,
  denied,
  invalid,
  keyFor,
  type Proposal,
  ServiceInput,
  same,
  uncertain,
} from './contracts';
import { hasTargets, propose, sameTargets } from './normalize';
import { readServicesReport } from './read';

interface Request {
  method: 'POST' | 'PUT' | 'DELETE';
  id?: number;
  proposal?: Proposal;
  body?: string;
}

async function prepare(
  report: CheckReport,
  change: CheckChange,
  input: ServiceInput,
): Promise<Request> {
  if (change.type === 'delete') {
    const initial = report.services.find((item) => item.id === change.id);
    if (!initial?.editable || !hasTargets(report, initial.branches))
      throw changed();
    if (change.confirmation !== initial.name) throw invalid();
    return { method: 'DELETE', id: change.id };
  }
  if (change.type !== 'save' || change.confirmed !== true) throw invalid();
  const proposal = await propose(report, change.proposal, input);
  if (!same(proposal, change.proposal)) throw changed();
  if (!proposal.endpoint.secure && change.allowHttp !== true) throw invalid();
  const initial = report.services.find((item) => item.id === proposal.id);
  const body = JSON.stringify({
    ...(proposal.name !== initial?.name && { name: proposal.name }),
    ...(proposal.replace &&
      !same(initial?.endpoint, proposal.endpoint) && {
        external_url: input.address,
      }),
    ...(!initial && input.secret && { shared_secret: input.secret }),
    ...(!sameTargets(proposal.branches, initial?.branches ?? []) && {
      protected_branch_ids: proposal.branches.map(({ id }) => id),
    }),
  });
  return { method: initial ? 'PUT' : 'POST', id: proposal.id, proposal, body };
}

function verifyStatus(status: number, method: Request['method']) {
  if ([401, 403].includes(status)) throw denied();
  if ([404, 409, 412].includes(status)) throw changed();
  if (status === 429) throw new LocalizedError('statusServices.limited');
  if ([400, 405, 422].includes(status))
    throw new LocalizedError('statusServices.rejected');
  if (
    status === 200 ||
    (method === 'POST' && status === 201) ||
    (method === 'DELETE' && status === 204)
  )
    return;
  throw uncertain();
}

function verifySaved(
  previous: CheckReport,
  report: CheckReport,
  { id, proposal }: Request,
) {
  if (
    !same(previous.access, report.access) ||
    !same(previous.branches, report.branches)
  )
    throw uncertain();
  const saved =
    proposal &&
    report.services.find((item) =>
      id === undefined
        ? !previous.services.some((old) => old.id === item.id)
        : item.id === id,
    );
  if (
    !same(
      previous.services.filter((item) => item.id !== id),
      report.services.filter((item) => item !== saved),
    )
  )
    throw uncertain();
  if (
    proposal &&
    (!saved?.editable ||
      proposal.name !== saved.name ||
      proposal.hmac !== saved.hmac ||
      !same(proposal.endpoint, saved.endpoint) ||
      !sameTargets(proposal.branches, saved.branches))
  )
    throw uncertain();
  return report;
}

async function write(
  scope: CheckScope,
  report: CheckReport,
  request: Request,
  signal: AbortSignal,
) {
  const { connection } = scope;
  const path =
    basePath(scope) + (request.id === undefined ? '' : `/${request.id}`);
  const response = await fetch(
    resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
    {
      method: request.method,
      signal,
      redirect: 'error',
      headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
        'PRIVATE-TOKEN': connection.gitToken,
        ...(request.body && { 'Content-Type': 'application/json' }),
      }),
      body: request.body,
    },
  ).catch(() => {
    throw uncertain();
  });
  verifyStatus(response.status, request.method);
  // GitLab does not document a uniform response body for these writes.
  // Verify the full collection, including untouched checks, after a success.
  const fresh = await readServicesReport(scope, signal).catch(() => {
    throw uncertain();
  });
  return verifySaved(report, fresh, request);
}

export async function saveStatusService(
  scope: CheckScope,
  report: CheckReport,
  change: CheckChange,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  const original = change.type === 'save' ? change.input : undefined;
  const input = new ServiceInput(
    original?.address ?? '',
    original?.secret ?? '',
  );
  try {
    signal.throwIfAborted();
    const target = { ...scope, connection: { ...scope.connection } };
    if (!isCurrent() || report.access.key !== keyFor(target)) throw changed();
    const snapshot = JSON.stringify([report, change]);
    const current = () =>
      isCurrent() &&
      keyFor(target) === keyFor(scope) &&
      scope.connection.gitToken === target.connection.gitToken &&
      snapshot === JSON.stringify([report, change]) &&
      (!original ||
        (change.type === 'save' &&
          change.input === original &&
          original.address === input.address &&
          original.secret === input.secret));
    const request = await prepare(report, change, input);
    if (!current()) throw changed();
    const fresh = await readServicesReport(target, signal);
    signal.throwIfAborted();
    if (!current() || !same(fresh, report)) throw changed();
    const result = await write(target, fresh, request, signal);
    if (!current()) throw uncertain();
    return result;
  } finally {
    original?.clear();
    input.clear();
  }
}
