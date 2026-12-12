import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { LocalResult } from '@/shared/lib/local-copies/types';

export interface LocalCopiesContext {
  connection: GitLabConnection;
  project: GitLabProjectDC;
}

export const copyScope = ({ connection, project }: LocalCopiesContext) => ({
  connectionId: connection.id,
  projectId: project.id,
});

export class LocalCopyUiError extends LocalizedError {}

export function unwrapLocal<T>(result: LocalResult<T>): T {
  if (result.ok) return result.value;
  throw new LocalCopyUiError(`localCopies.${result.error}`);
}

export function localError(error: unknown) {
  return error instanceof LocalCopyUiError
    ? error.message
    : t('localCopies.lookupFailed');
}

export function checkoutLabel(branch: string | null, head: string | null) {
  return (
    branch ??
    (head
      ? t('localCopies.detached', { sha: head.slice(0, 8) })
      : t('localCopies.noCommits'))
  );
}
