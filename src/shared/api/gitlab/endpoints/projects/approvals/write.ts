import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  gitlabFetch,
  resolveGitlabRequestUrl,
} from '../../../client';
import { positive } from '../../merge-requests/approval-rules/contracts';
import { checkApprovers } from './approvers';
import {
  type ApprovalChange,
  type ApprovalReport,
  type ApprovalScope,
  basePath,
  changed,
  denied,
  groupExperiment,
  mayEditRules,
  resourceKey,
  same,
  uncertain,
} from './contracts';
import { readApprovals, readBranches } from './read';
import {
  type ApprovalRule,
  branches,
  parseRule,
  sameRule,
  validRule,
} from './rules';
import { expectedPolicy, parsePolicy, validatePatch } from './settings';

interface Request {
  path: string;
  method: 'PUT' | 'POST' | 'DELETE';
  body?: Record<string, unknown>;
  previous?: ApprovalRule;
}

function prepare(
  scope: ApprovalScope,
  report: ApprovalReport,
  change: ApprovalChange,
): Request {
  const project = scope.kind === 'projects';
  const uri = basePath(scope);
  if (report.access.resource !== resourceKey(scope) || !report.access.editable)
    throw denied();
  if (change.type === 'settings') {
    if (change.confirmed !== true) throw denied();
    validatePatch(report.policy, change.patch);
    return {
      method: 'PUT',
      path: `${uri}/merge_request_approval_setting`,
      body: { ...change.patch },
    };
  }
  if (
    (!project && !groupExperiment(scope)) ||
    !report.rules ||
    !mayEditRules(report)
  )
    throw denied();
  const previous =
    change.type === 'create'
      ? undefined
      : report.rules.find((item) => item.id === change.id);
  if (change.type !== 'create' && !previous?.editable) throw denied();
  const path = `${uri}/approval_rules${previous ? `/${previous.id}` : ''}`;
  if (change.type === 'delete') {
    if (!project || !previous || change.confirmation !== previous.name)
      throw denied();
    return { path, previous, method: 'DELETE' };
  }
  const { fields } = change;
  if (
    change.confirmed !== true ||
    !validRule(fields, scope.kind) ||
    (previous && (fields.any !== previous.any || sameRule(fields, previous))) ||
    !same(branches(fields.branches), fields.branches)
  )
    throw changed();
  if (
    report.rules.some(
      (item) =>
        item !== previous &&
        (item.name === fields.name || (item.any && fields.any)),
    )
  )
    throw new LocalizedError('approvalRules.duplicate');
  // The service selects any_approver only for an empty approver list.
  // Always send complete direct lists, never the expanded eligible_approvers.
  return {
    path,
    previous,
    method: previous ? 'PUT' : 'POST',
    body: {
      name: fields.name,
      approvals_required: fields.required,
      user_ids: fields.members
        .filter((item) => item.kind === 'user')
        .map((item) => item.id),
      group_ids: fields.members
        .filter((item) => item.kind === 'group')
        .map((item) => item.id),
      ...(project && {
        applies_to_all_protected_branches: fields.mode === 'protected',
        protected_branch_ids: fields.branches.map((item) => item.id),
      }),
    },
  };
}

async function checkRule(
  scope: ApprovalScope,
  request: Request,
  signal: AbortSignal,
) {
  // Only the project API has a GET for an individual rule. Its DELETE
  // implements destroy_conditionally! using If-Unmodified-Since.
  if (scope.kind !== 'projects' || !request.previous) return;
  const response = await gitlabFetch(scope.connection, request.path, signal, {
    cache: 'no-store',
  });
  if (!same(parseRule(await response.json(), scope.kind), request.previous))
    throw changed();
  const date = response.headers.get('Date');
  if (request.method === 'DELETE' && date && Number.isFinite(Date.parse(date)))
    return new Date(date).toUTCString();
}

function verifyReport(
  previous: ApprovalReport,
  current: ApprovalReport,
  policyOnly: boolean,
) {
  if (!current.access.editable) throw denied();
  if (
    !same(previous.access, current.access) ||
    !same(previous.policy, current.policy) ||
    (!policyOnly && !same(previous.rules, current.rules))
  )
    throw changed();
}

async function preflight(
  scope: ApprovalScope,
  report: ApprovalReport,
  change: ApprovalChange,
  signal: AbortSignal,
) {
  const request = prepare(scope, report, change);
  if (change.type === 'create' || change.type === 'edit') {
    const { fields } = change;
    await checkApprovers(scope, fields.members, signal);
    if (fields.branches.length || request.previous?.branches.length) {
      const choices = await readBranches(scope, signal);
      for (const wanted of [
        ...fields.branches,
        ...(request.previous?.branches ?? []),
      ])
        if (!choices.some((item) => same(item, wanted))) throw changed();
    }
  }
  const current = await readApprovals(scope, signal);
  verifyReport(report, current, change.type === 'settings');
  prepare(scope, current, change);
  const date = await checkRule(scope, request, signal);
  return { request, date };
}

async function verifySaved(
  scope: ApprovalScope,
  previous: ApprovalReport,
  change: ApprovalChange,
  response: Response,
  signal: AbortSignal,
) {
  if ([401, 403].includes(response.status)) throw denied();
  if ([404, 409, 412].includes(response.status)) throw changed();
  if ([400, 405, 422, 429].includes(response.status))
    throw new LocalizedError('approvalDefaults.rejected');
  const expectedStatus =
    change.type === 'delete' ? 204 : change.type === 'create' ? 201 : 200;
  if (response.status !== expectedStatus) throw uncertain();
  const result = change.type === 'delete' ? undefined : await response.json();
  const current = await readApprovals(scope, signal);
  if (!same(previous.access, current.access)) throw uncertain();
  if (change.type === 'settings') {
    const expected = expectedPolicy(previous.policy, change.patch);
    if (
      !same(parsePolicy(result, scope.kind), expected) ||
      !same(current.policy, expected)
    )
      throw uncertain();
    return current;
  }
  if (!current.rules || !same(previous.policy, current.policy))
    throw uncertain();
  const unaffected = previous.rules?.filter(
    (item) => change.type === 'create' || item.id !== change.id,
  );
  if (
    !unaffected?.every((item) =>
      same(
        item,
        current.rules!.find((next) => next.id === item.id),
      ),
    )
  )
    throw uncertain();
  if (change.type === 'delete') {
    if (current.rules.some((item) => item.id === change.id)) throw uncertain();
  } else {
    const saved = parseRule(result, scope.kind);
    if (
      !positive(saved.id) ||
      !saved.editable ||
      !sameRule(saved, change.fields) ||
      (change.type === 'edit'
        ? saved.id !== change.id
        : previous.rules?.some((item) => item.id === saved.id)) ||
      !same(
        saved,
        current.rules.find((rule) => rule.id === saved.id),
      )
    )
      throw uncertain();
  }
  return current;
}

export async function saveApprovals(
  scope: ApprovalScope,
  report: ApprovalReport,
  change: ApprovalChange,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  signal.throwIfAborted();
  if (!isCurrent()) throw changed();
  const target = { ...scope, connection: { ...scope.connection } };
  const snapshot = JSON.stringify([report, change]);
  const { request, date } = await preflight(target, report, change, signal);
  signal.throwIfAborted();
  if (
    !isCurrent() ||
    resourceKey(scope) !== resourceKey(target) ||
    scope.connection.gitToken !== target.connection.gitToken ||
    snapshot !== JSON.stringify([report, change])
  )
    throw changed();
  const { connection } = target;
  try {
    const response = await fetch(
      resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${request.path}`),
      {
        method: request.method,
        signal,
        redirect: 'error',
        headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
          'PRIVATE-TOKEN': connection.gitToken,
          ...(request.body && { 'Content-Type': 'application/json' }),
          ...(date && { 'If-Unmodified-Since': date }),
        }),
        body: request.body && JSON.stringify(request.body),
      },
    );
    const saved = await verifySaved(
      target,
      report,
      change,
      response,
      signal,
    ).catch((error) => {
      // A successful write followed by a failed read has an unknown outcome.
      if (response.ok) throw uncertain();
      throw error;
    });
    if (!isCurrent() || snapshot !== JSON.stringify([report, change]))
      throw uncertain();
    return saved;
  } catch (error) {
    signal.throwIfAborted();
    if (
      error instanceof LocalizedError &&
      error.key.startsWith('approvalDefaults.')
    )
      throw error;
    throw uncertain();
  }
}
