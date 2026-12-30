import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { GitLabApiError, GitLabGraphqlError } from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';
import { positive } from '../../merge-requests/approval-rules/contracts';
import { readAccess } from '../planning/access';
import {
  basePath,
  changed,
  denied,
  type LabelReport,
  type LabelScope,
  same,
} from './contracts';
import { parseLabel, revision } from './normalize';

function list(scope: LabelScope, ancestors: boolean, signal: AbortSignal) {
  const ids = new Set<number>();
  return fetchPaginatedItemsByKey(
    (item: Record<string, unknown>) => {
      if (!positive(item?.id) || ids.has(item.id)) throw changed();
      ids.add(item.id);
      return item.id;
    },
    scope.connection,
    basePath(scope),
    {
      include_ancestor_groups: ancestors,
      with_counts: ancestors,
      ...(scope.kind === 'groups' && {
        include_descendant_groups: false,
        only_group_labels: true,
      }),
    },
    signal,
    undefined,
    'no-store',
  );
}
export function labelError(error: unknown) {
  if (
    error instanceof LocalizedError &&
    error.key.startsWith('resourceLabels.')
  )
    return error;
  if (
    error instanceof GitLabGraphqlError ||
    (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
  )
    return denied();
  if (error instanceof GitLabApiError && error.status === 429)
    return new LocalizedError('resourceLabels.limited');
  return new LocalizedError('resourceLabels.failed');
}
export async function readLabels(
  scope: LabelScope,
  signal: AbortSignal,
): Promise<LabelReport> {
  signal.throwIfAborted();
  try {
    const access = await readAccess(scope, 'labels', signal);
    signal.throwIfAborted();
    // A group label has no source ID in REST. Compare IDs, not names:
    // two different labels can have the same title anywhere in this tree.
    const [all, own] = await Promise.all([
      list(scope, true, signal),
      list(scope, false, signal),
    ]);
    signal.throwIfAborted();
    const local = new Map(
      own.map((row) => {
        const item = parseLabel(scope, row, true);
        return [item.id, item];
      }),
    );
    const items = all.map((row) => {
      const initial = local.get(Number(row.id));
      const item = parseLabel(scope, row, !!initial);
      if (initial && !same(revision(initial), revision(item))) throw changed();
      local.delete(item.id);
      return item;
    });
    if (local.size) throw changed();
    return { access, items };
  } catch (error) {
    signal.throwIfAborted();
    throw labelError(error);
  }
}
