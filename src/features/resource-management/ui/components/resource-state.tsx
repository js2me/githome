import type {
  GitLabGroupDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';

export function ResourceState(props: {
  resource?: GitLabGroupDC | GitLabProjectDC;
  parentDeletion?: boolean;
}) {
  const pending = () =>
    props.parentDeletion ||
    props.resource?.marked_for_deletion_at ||
    props.resource?.marked_for_deletion_on;
  return (
    <>
      {(pending() || props.resource?.archived) && (
        <span
          class="inline-flex shrink-0 items-center rounded-md border border-border-default px-1.5 py-0.5 font-medium text-xs"
          classList={{
            'text-fg-muted': !pending(),
            'text-danger-fg': !!pending(),
          }}
          data-resource-state={pending() ? 'pending' : 'archived'}
          title={
            props.parentDeletion ? t('management.parentDeletion') : undefined
          }
        >
          {t(pending() ? 'home.pendingRemoval' : 'home.archivedProject')}
        </span>
      )}
    </>
  );
}
