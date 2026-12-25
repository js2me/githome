import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
export function IssueError(props: { error: unknown; retry?: () => void }) {
  return (
    <>
      {props.error != null && (
        <StatusMessage error className="mt-2 break-words">
          {props.error instanceof Error
            ? props.error.message
            : t('common.couldNotCompleteTheAction')}
          {props.retry && (
            <button
              type="button"
              class="glass-control issue-button ml-2"
              onClick={props.retry}
            >
              {t('common.retry')}
            </button>
          )}
        </StatusMessage>
      )}
    </>
  );
}
