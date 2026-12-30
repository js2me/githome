import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  fetchGitlabJson,
  resolveGitlabRequestUrl,
} from '../../../client';
import { manageRules } from './access';
import { verifyMembers } from './candidates';
import {
  changed,
  count,
  denied,
  endpoints,
  type Fields,
  type Management,
  memberKey,
  type Operation,
  positive,
  type Rule,
  type Scope,
  sameFields,
  uncertain,
} from './contracts';
import { normalize, type RawRule } from './normalize';

export function needsConfirmation(fields: Fields, previous?: Rule) {
  return (
    fields.required === 0 ||
    !!(
      previous &&
      (fields.required < previous.required ||
        previous.members.some(
          (item) =>
            !fields.members.some(
              (member) => memberKey(item) === memberKey(member),
            ),
        ))
    )
  );
}

export function validFields(fields: Fields) {
  return (
    !!fields.name.trim() &&
    Array.from(fields.name).length <= 1024 &&
    !/[\r\n]/.test(fields.name) &&
    count(fields.required) &&
    fields.required <= 100 &&
    fields.members.length > 0 &&
    fields.members.every(
      (item) =>
        (item.kind === 'group' || item.kind === 'user') &&
        positive(item.id) &&
        !!item.path,
    ) &&
    new Set(fields.members.map(memberKey)).size === fields.members.length &&
    (fields.members.some((item) => item.kind === 'group') ||
      fields.required <= fields.members.length)
  );
}

function prepare(scope: Scope, management: Management, operation: Operation) {
  const { report, access } = management;
  const { rules } = endpoints(scope);
  const previous =
    operation.kind === 'create'
      ? undefined
      : report.rules.find((item) => item.id === operation.id);
  if (operation.kind === 'create') {
    if (!access.add) throw denied();
  } else if (!previous?.editable || !access.editable.includes(operation.id))
    throw denied();
  const path = previous ? `${rules}/${previous.id}` : rules;
  if (operation.kind === 'delete') {
    if (!previous || operation.confirmation !== previous.name) throw changed();
    return { method: 'DELETE', path, previous };
  }
  const { fields } = operation;
  if (
    !validFields(fields) ||
    fields.name !== fields.name.trim() ||
    (needsConfirmation(fields, previous) && operation.confirm !== true)
  )
    throw new LocalizedError('approvalRules.invalid');
  if (previous && sameFields(fields, previous))
    throw new LocalizedError('approvalRules.unchanged');
  if (
    report.rules.some((rule) => rule !== previous && rule.name === fields.name)
  )
    throw new LocalizedError('approvalRules.duplicate');
  // A nonempty, explicit approver set creates a "regular" rule. Leaving
  // it blank would create an any-approver rule on GitLab 19.7.
  return {
    method: previous ? 'PUT' : 'POST',
    path,
    previous,
    body: {
      name: fields.name,
      approvals_required: fields.required,
      user_ids: fields.members
        .filter((member) => member.kind === 'user')
        .map((item) => item.id),
      group_ids: fields.members
        .filter((member) => member.kind === 'group')
        .map((item) => item.id),
    },
  };
}

async function checkResponse(
  response: Response,
  management: Management,
  operation: Operation,
) {
  if ([401, 403].includes(response.status)) throw denied();
  if ([404, 409, 412].includes(response.status)) throw changed();
  if ([400, 405, 422, 429].includes(response.status))
    throw new LocalizedError('approvalRules.rejected');
  if (operation.kind === 'delete') {
    if (response.status !== 204) throw uncertain();
    return;
  }
  if (
    response.status !== 200 &&
    !(response.status === 201 && operation.kind === 'create')
  )
    throw uncertain();
  let rule: Rule;
  try {
    rule = normalize(await response.json(), true);
  } catch {
    throw uncertain();
  }
  if (
    !rule.editable ||
    !sameFields(rule, operation.fields) ||
    (operation.kind === 'edit'
      ? rule.id !== operation.id
      : management.report.rules.some((item) => item.id === rule.id))
  )
    throw uncertain();
}

export async function saveRule(
  scope: Scope,
  management: Management,
  operation: Operation,
  signal: AbortSignal,
  isCurrent: () => boolean = () => true,
) {
  const target = { ...scope, connection: { ...scope.connection } };
  const expected = JSON.stringify([scope, management, operation]);
  const { path, method, body, previous } = prepare(
    target,
    management,
    operation,
  );
  signal.throwIfAborted();
  if (!isCurrent()) throw changed();
  if (operation.kind !== 'delete')
    await verifyMembers(
      target,
      management.access,
      operation.fields.members,
      signal,
    );
  const latest = await manageRules(target, management.report, signal);
  if (JSON.stringify(latest.access) !== JSON.stringify(management.access))
    throw changed();
  prepare(target, latest, operation);
  const { connection } = target;
  if (previous) {
    // Confirm this is the MR's own rule, even if a rule ID collides
    // between a project default and a local record.
    const current = await fetchGitlabJson<RawRule>(connection, path, {
      signal,
      cache: 'no-store',
    });
    const rule = normalize(current, true);
    if (
      rule.id !== previous.id ||
      !rule.editable ||
      !sameFields(rule, previous)
    )
      throw changed();
  }
  signal.throwIfAborted();
  if (
    !isCurrent() ||
    expected !== JSON.stringify([scope, management, operation])
  )
    throw changed();
  try {
    const response = await fetch(
      resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
      {
        method,
        signal,
        cache: 'no-store',
        redirect: 'error',
        headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
          'PRIVATE-TOKEN': connection.gitToken,
          ...(body && { 'Content-Type': 'application/json' }),
        }),
        body: body && JSON.stringify(body),
      },
    );
    await checkResponse(response, latest, operation);
  } catch (error) {
    if (error instanceof LocalizedError) throw error;
    throw uncertain();
  }
}
