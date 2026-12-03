import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';

export const IssueError = observer(function IssueError({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  if (error == null) return null;
  return (
    <StatusMessage error className="mt-2 break-words">
      {error instanceof Error
        ? error.message
        : t('common.couldNotCompleteTheAction')}
      {retry && (
        <button
          type="button"
          className="glass-control issue-button ml-2"
          onClick={retry}
        >
          {t('common.retry')}
        </button>
      )}
    </StatusMessage>
  );
});
